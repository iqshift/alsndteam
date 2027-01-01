import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { initializeApp, cert, getApps, App } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import * as path from 'path';
import * as fs from 'fs';

// ─── القوالب الافتراضية (تُستخدم إذا لم تُخزَّن قوالب مخصصة في DB) ──────────
export const DEFAULT_NOTIFICATION_TEMPLATES: Record<string, { title: string; body: string; variables: string[] }> = {
  newOrderBroadcast: {
    title: '🚗 طلب توصيل جديد #{{orderNumber}}',
    body: 'إلى: {{address}} • سعر التوصيل: {{price}} د.ع',
    variables: ['orderNumber', 'address', 'price'],
  },
  orderAssigned: {
    title: '✅ تم قبول الطلب #{{orderNumber}}',
    body: 'الكابتن {{driverName}} في طريقه إليك',
    variables: ['orderNumber', 'driverName'],
  },
  orderArrivedRestaurant: {
    title: '📍 الكابتن وصل للمطعم #{{orderNumber}}',
    body: 'الكابتن {{driverName}} وصل ويستلم طلبك الآن',
    variables: ['orderNumber', 'driverName'],
  },
  orderPickedUp: {
    title: '🏃 الطلب في الطريق #{{orderNumber}}',
    body: 'الكابتن {{driverName}} يتجه إلى الزبون الآن',
    variables: ['orderNumber', 'driverName'],
  },
  orderDelivered: {
    title: '🎉 تم التوصيل بنجاح! #{{orderNumber}}',
    body: 'تم إيصال طلبك بنجاح. شكراً لاستخدامك تيم السند!',
    variables: ['orderNumber'],
  },
  orderCancelled: {
    title: '❌ تم إلغاء الطلب #{{orderNumber}}',
    body: 'تم إلغاء الطلب. يمكنك إنشاء طلب جديد في أي وقت',
    variables: ['orderNumber'],
  },
  noDriversAvailable: {
    title: '⏳ لا يوجد كابتن متاح #{{orderNumber}}',
    body: 'لم نتمكن من إيجاد كابتن الآن. سيتم إعادة المحاولة تلقائياً',
    variables: ['orderNumber'],
  },
  lowWalletBalance: {
    title: '⚠️ رصيد المحفظة منخفض',
    body: 'رصيدك الحالي: {{balance}} د.ع. يرجى شحن المحفظة لاستمرار العمل',
    variables: ['balance'],
  },
  walletRecharged: {
    title: '💰 تم شحن المحفظة',
    body: 'تم إضافة {{amount}} د.ع • الرصيد الجديد: {{newBalance}} د.ع',
    variables: ['amount', 'newBalance'],
  },
};

// أسماء القوالب بالعربية للعرض في لوحة التحكم
export const TEMPLATE_LABELS: Record<string, string> = {
  newOrderBroadcast: '🚗 طلب جديد للسائق',
  orderAssigned: '✅ قبول الطلب (للمطعم)',
  orderArrivedRestaurant: '📍 وصول الكابتن للمطعم',
  orderPickedUp: '🏃 الكابتن في الطريق للزبون',
  orderDelivered: '🎉 تم التوصيل',
  orderCancelled: '❌ إلغاء الطلب',
  noDriversAvailable: '⏳ لا يوجد كابتن متاح',
  lowWalletBalance: '⚠️ رصيد منخفض (للسائق)',
  walletRecharged: '💰 شحن المحفظة (للسائق)',
};


@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private firebaseInitialized = false;
  private firebaseApp: App | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  onModuleInit() {
    try {
      const serviceAccountPath = path.join(process.cwd(), 'firebase-service-account.json');

      if (!fs.existsSync(serviceAccountPath)) {
        this.logger.error(`firebase-service-account.json not found at: ${serviceAccountPath}`);
        return;
      }

      const existingApps = getApps();
      if (existingApps.length === 0) {
        const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
        this.firebaseApp = initializeApp({
          credential: cert(serviceAccount),
        });
        this.logger.log('Firebase Admin SDK initialized successfully.');
      } else {
        this.firebaseApp = existingApps[0];
        this.logger.log('Firebase Admin SDK already initialized, reusing existing app.');
      }
      this.firebaseInitialized = true;
    } catch (error) {
      this.logger.error('Failed to initialize Firebase Admin SDK:', error.message);
      this.logger.error(error.stack);
    }
  }

  // ─── جلب القوالب من DB (مع fallback للقوالب الافتراضية) ──────────────────
  async getTemplates(): Promise<Record<string, { title: string; body: string; variables: string[] }>> {
    const adminSettings = await this.prisma.adminSettings.findUnique({ where: { id: 'default' } });
    const stored = (adminSettings?.settings as any)?.notificationTemplates ?? {};

    // دمج القوالب المخصصة مع الافتراضية (المخصصة تُقدَّم على الافتراضية)
    const result: Record<string, { title: string; body: string; variables: string[] }> = {};
    for (const key of Object.keys(DEFAULT_NOTIFICATION_TEMPLATES)) {
      result[key] = {
        ...DEFAULT_NOTIFICATION_TEMPLATES[key],
        ...(stored[key] ? { title: stored[key].title, body: stored[key].body } : {}),
      };
    }
    return result;
  }

  // ─── حفظ القوالب المعدَّلة في DB ─────────────────────────────────────────
  async updateTemplates(updates: Record<string, { title: string; body: string }>) {
    const adminSettings = await this.prisma.adminSettings.findUnique({ where: { id: 'default' } });
    const settings = (adminSettings?.settings as any) ?? {};
    const existing = settings.notificationTemplates ?? {};
    const merged = { ...existing, ...updates };

    await this.prisma.adminSettings.upsert({
      where: { id: 'default' },
      update: { settings: { ...settings, notificationTemplates: merged } },
      create: { id: 'default', settings: { notificationTemplates: merged } },
    });
    this.logger.log(`Updated ${Object.keys(updates).length} notification templates`);
  }

  // ─── إعادة تعيين قالب واحد أو جميع القوالب للافتراضي ────────────────────
  async resetTemplates(key?: string) {
    const adminSettings = await this.prisma.adminSettings.findUnique({ where: { id: 'default' } });
    const settings = (adminSettings?.settings as any) ?? {};
    const notificationTemplates = settings.notificationTemplates ?? {};
    if (key) {
      delete notificationTemplates[key];
    } else {
      Object.keys(DEFAULT_NOTIFICATION_TEMPLATES).forEach(k => delete notificationTemplates[k]);
    }
    await this.prisma.adminSettings.upsert({
      where: { id: 'default' },
      update: { settings: { ...settings, notificationTemplates } },
      create: { id: 'default', settings: { notificationTemplates } },
    });
  }

  // ─── استبدال المتغيرات {{varName}} بالقيم الفعلية ──────────────────────
  private interpolate(template: string, vars: Record<string, string | number>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
      vars[key] !== undefined ? String(vars[key]) : `{{${key}}}`,
    );
  }

  // ─── جلب قالب مع استبدال المتغيرات ─────────────────────────────────────
  private async renderTemplate(
    templateKey: string,
    vars: Record<string, string | number>,
  ): Promise<{ title: string; body: string }> {
    const templates = await this.getTemplates();
    const tpl = templates[templateKey] ?? DEFAULT_NOTIFICATION_TEMPLATES[templateKey];
    return {
      title: this.interpolate(tpl.title, vars),
      body: this.interpolate(tpl.body, vars),
    };
  }

  // ─── إرسال إشعار لتوكن واحد ───────────────────────────────────────────────
  async sendToToken(
    token: string,
    title: string,
    body: string,
    imageUrl?: string,
    data?: Record<string, string>,
  ): Promise<boolean> {
    if (!this.firebaseInitialized || !token || token.trim() === '') return false;

    // تحويل المسار النسبي لرابط مطلق ليعمل الإشعار بالصورة على الهاتف
    let formattedImageUrl = imageUrl;
    if (formattedImageUrl && !formattedImageUrl.startsWith('http')) {
      const cleanPath = formattedImageUrl.startsWith('/') ? formattedImageUrl.slice(1) : formattedImageUrl;
      formattedImageUrl = `https://teamsanad.com/${cleanPath}`;
    }

    try {
      const isNewOrderNotification = data?.type === 'new_order';
      const notificationData: Record<string, string> = {
        ...(data ?? {}),
        title,
        body,
      };
      const androidChannelId = isNewOrderNotification
        ? 'driver_new_order_alarm_channel'
        : 'alsnd_channel';
      const androidSound = isNewOrderNotification ? 'new_order_alarm' : 'default';

      await getMessaging(this.firebaseApp!).send({
        token,
        ...(!isNewOrderNotification
          ? {
              notification: {
                title,
                body,
                ...(formattedImageUrl ? { imageUrl: formattedImageUrl } : {}),
              },
            }
          : {}),
        android: {
          priority: 'high',
          ttl: isNewOrderNotification ? 30000 : 0,
          ...(!isNewOrderNotification
            ? {
                notification: {
                  sound: androidSound,
                  priority: 'max',    // ← رُقِّيَت من high إلى max لاختراق Doze Mode وشاشة القفل
                  channelId: androidChannelId,
                  visibility: 'public', // ← يظهر الإشعار كاملاً على شاشة القفل دون النقر
                  ...(formattedImageUrl ? { imageUrl: formattedImageUrl } : {}),
                },
              }
            : {}),
        },
        apns: {
          headers: {
            'apns-priority': '10', // ← أعلى أولوية في iOS
          },
          payload: {
            aps: {
              ...(isNewOrderNotification ? { alert: { title, body } } : {}),
              sound: 'default',
              badge: 1,
              'content-available': 1,
            },
          },
          fcmOptions: {
            ...(formattedImageUrl ? { imageUrl: formattedImageUrl } : {}),
          },
        },
        data: notificationData,
      });
      return true;
    } catch (err) {
      const errMsg: string = err.message || '';
      this.logger.error(`sendToToken failed for token ${token.slice(0, 20)}...: ${errMsg}`);
      // حذف التوكن المنتهي تلقائياً من قاعدة البيانات
      if (errMsg.includes('NotRegistered') || errMsg.includes('UNREGISTERED') || errMsg.includes('registration-token-not-registered')) {
        await this.clearInvalidToken(token);
      }
      return false;
    }
  }

  // ─── حذف التوكن المنتهي من DB تلقائياً ─────────────────────────────────────
  private async clearInvalidToken(token: string) {
    try {
      // حذف من السائقين
      await this.prisma.driver.updateMany({
        where: { fcmToken: token },
        data: { fcmToken: null },
      });
      // حذف من المطاعم
      await this.prisma.restaurant.updateMany({
        where: { fcmToken: token },
        data: { fcmToken: null },
      });
      this.logger.warn(`Cleared invalid FCM token from DB: ${token.slice(0, 20)}...`);
    } catch (e) {
      this.logger.error(`Failed to clear invalid token: ${e.message}`);
    }
  }

  // ─── إشعار تلقائي: طلب جديد للسائق (Broadcast) ─────────────────
  async notifyDriverNewOrder(
    driverId: string,
    orderNumber: number,
    address: string,
    price: number,
    orderId?: string,
    decisionDuration = 30,
  ) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: { fcmToken: true },
    });
    if (!driver?.fcmToken) return;

    const tpl = await this.renderTemplate('newOrderBroadcast', { orderNumber, address, price });
    await this.sendToToken(driver.fcmToken, tpl.title, tpl.body, undefined, {
      type: 'new_order',
      ...(orderId ? { orderId } : {}),
      orderNumber: String(orderNumber),
      deliveryPrice: String(price),
      decisionDuration: String(decisionDuration),
    });
    this.logger.log(`Sent new order notification to driver ${driverId}`);
  }

  // ─── إشعار تلقائي: تفعيل وموافقة حساب المطعم ────────────────────────────
  async notifyRestaurantApproved(restaurantId: string) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { fcmToken: true, name: true },
    });
    if (!restaurant?.fcmToken) return;

    const title = 'تم تفعيل حسابك بنجاح! 🎉';
    const body = `تهانينا! تمت الموافقة على طلب تسجيل حساب ${restaurant.name || 'مطعمك'} وتفعيله رسمياً. يمكنك الآن استخدام المنصة وإرسال الطلبات.`;

    await this.sendToToken(restaurant.fcmToken, title, body, undefined, {
      type: 'account_approved',
      restaurantId,
    });
    this.logger.log(`Sent account_approved FCM notification to restaurant ${restaurantId}`);
  }

  // ─── إشعار تلقائي: تفعيل وموافقة حساب السائق ────────────────────────────
  async notifyDriverApproved(driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: { fcmToken: true, name: true },
    });
    if (!driver?.fcmToken) return;

    const title = 'تم تفعيل حسابك ككابتن توصيل! 🚀🎉';
    const body = `أهلاً بك كابتن ${driver.name || ''}! تمت الموافقة على حسابك وتنسيقه على المنصة. يمكنك الآن استقبال طلبات التوصيل.`;

    await this.sendToToken(driver.fcmToken, title, body, undefined, {
      type: 'account_approved',
      driverId,
    });
    this.logger.log(`Sent account_approved FCM notification to driver ${driverId}`);
  }

  // ─── إشعار تلقائي: رفض طلب تسجيل المطعم ────────────────────────────
  async notifyRestaurantRejected(restaurantId: string, reason: string) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { fcmToken: true },
    });
    if (!restaurant?.fcmToken) return;

    const title = 'تم رفض طلب التسجيل ❌';
    const body = `سبب الرفض: ${reason || 'تم رفض الطلب من قبل الإدارة'}`;

    await this.sendToToken(restaurant.fcmToken, title, body, undefined, {
      type: 'account_rejected',
      reason: reason || '',
    });
    this.logger.log(`Sent account_rejected notification to restaurant ${restaurantId}`);
  }

  // ─── إشعار تلقائي: تحديث حالة الطلب للمطعم ────────────────────────────
  async notifyRestaurantOrderStatus(
    restaurantId: string,
    orderNumber: number,
    status: string,
    driverName?: string,
    imageUrl?: string,
  ) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { fcmToken: true },
    });
    if (!restaurant?.fcmToken) return;

    const driver = driverName ?? 'الكابتن';
    const vars = { orderNumber, driverName: driver };

    let templateKey: string;
    switch (status) {
      case 'assigned':
        templateKey = 'orderAssigned';
        break;
      case 'arrived_at_restaurant':
        templateKey = 'orderArrivedRestaurant';
        break;
      case 'heading_to_customer':
        templateKey = 'orderPickedUp';
        break;
      case 'delivered':
        templateKey = 'orderDelivered';
        break;
      case 'cancelled':
        templateKey = 'orderCancelled';
        break;
      case 'no_drivers_available':
        templateKey = 'noDriversAvailable';
        break;
      default:
        return;
    }

    const tpl = await this.renderTemplate(templateKey, vars);
    await this.sendToToken(restaurant.fcmToken, tpl.title, tpl.body, imageUrl, {
      type: 'order_status',
      status,
      orderNumber: String(orderNumber),
    });
    this.logger.log(`Sent order status (${status}) notification to restaurant ${restaurantId}`);
  }

  // ─── إشعار تلقائي: رصيد منخفض ───────────────────────────────────────────
  async notifyDriverLowBalance(driverId: string, balance: number) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: { fcmToken: true },
    });
    if (!driver?.fcmToken) return;

    const tpl = await this.renderTemplate('lowWalletBalance', { balance });
    await this.sendToToken(driver.fcmToken, tpl.title, tpl.body, undefined, {
      type: 'low_balance',
      balance: String(balance),
    });
  }

  // ─── إشعار تلقائي: شحن المحفظة ────────────────────────────────────────
  async notifyDriverWalletRecharged(driverId: string, amount: number, newBalance: number) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: { fcmToken: true },
    });
    if (!driver?.fcmToken) return;

    const tpl = await this.renderTemplate('walletRecharged', { amount, newBalance });
    await this.sendToToken(driver.fcmToken, tpl.title, tpl.body, undefined, {
      type: 'wallet_recharged',
      amount: String(amount),
      newBalance: String(newBalance),
    });
  }

  // ─── إشعار مخصص جماعي من لوحة التحكم ─────────────────────────────────
  async unregisterToken(userId: string, userType: 'restaurant' | 'driver', token: string) {
    const where = { id: userId, fcmToken: token };
    if (userType === 'restaurant') {
      await this.prisma.restaurant.updateMany({ where, data: { fcmToken: null } });
    } else {
      await this.prisma.driver.updateMany({ where, data: { fcmToken: null } });
    }
    return { success: true };
  }

  async registerToken(userId: string, userType: 'restaurant' | 'driver', token: string) {
    await this.prisma.restaurant.updateMany({ where: { fcmToken: token }, data: { fcmToken: null } });
    await this.prisma.driver.updateMany({ where: { fcmToken: token }, data: { fcmToken: null } });
    if (userType === 'restaurant') {
      await this.prisma.restaurant.update({
        where: { id: userId },
        data: { fcmToken: token },
      });
      this.logger.log(`Registered FCM token for restaurant ${userId}`);
    } else {
      await this.prisma.driver.update({
        where: { id: userId },
        data: { fcmToken: token },
      });
      this.logger.log(`Registered FCM token for driver ${userId}`);
    }
    return { success: true };
  }

  async notifyDriverReward(
    driverId: string,
    amount: number,
    message?: string,
    denomination?: number,
  ) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      select: { fcmToken: true },
    });
    if (!driver?.fcmToken) return;

    const formattedAmount = Number(amount).toLocaleString('en-US');
    const title = 'مكافأة جديدة! 🎁';
    const body =
      message && message.trim().length > 0
        ? `تم إضافة ${formattedAmount} د.ع إلى محفظتك — ${message.trim()}`
        : `تم إضافة مكافأة بقيمة ${formattedAmount} د.ع إلى محفظتك`;

    await this.sendToToken(driver.fcmToken, title, body, undefined, {
      type: 'wallet_reward',
      amount: String(amount),
      message: message?.trim() || body,
      ...(denomination ? { denomination: String(denomination) } : {}),
    });
  }

  async sendCustomNotification(payload: {
    target: 'drivers' | 'restaurants' | 'zone_restaurants';
    ids?: string[];
    zoneId?: string;
    title: string;
    body: string;
    imageUrl?: string;
  }, governorateId: string | string[] | null = null) {
    const { target, ids, zoneId, title, body, imageUrl } = payload;
    this.logger.log(`Sending custom notification: target=${target}, title=${title}`);

    if (!['drivers', 'restaurants', 'zone_restaurants'].includes(target) ||
        (ids !== undefined && (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id)))) {
      throw new BadRequestException('الجهة المستهدفة غير صالحة');
    }
    if (Array.isArray(governorateId)) {
      if (governorateId.some(id => typeof id !== 'string' || !id.trim())) {
        throw new BadRequestException('المحافظات المحددة غير صالحة');
      }
      governorateId = [...new Set(governorateId)];
      if (governorateId.length) {
        const count = await this.prisma.governorate.count({ where: { id: { in: governorateId } } });
        if (count !== governorateId.length) throw new NotFoundException('بعض المحافظات غير موجودة');
      }
    } else if (governorateId !== null && typeof governorateId !== 'string') {
      throw new BadRequestException('المحافظات المحددة غير صالحة');
    }
    const scope = Array.isArray(governorateId)
      ? (governorateId.length ? { governorateId: { in: governorateId } } : {})
      : governorateId ? { governorateId } : {};
    if (target === 'zone_restaurants') {
      if (typeof zoneId !== 'string' || !zoneId) throw new BadRequestException('منطقة المطعم مطلوبة');
      const zone = await this.prisma.restaurantZone.findFirst({ where: { id: zoneId, ...scope }, select: { id: true } });
      if (!zone) throw new NotFoundException('المنطقة غير موجودة ضمن نطاق صلاحياتك');
    }
    const selection = target === 'zone_restaurants'
      ? { restaurantZoneId: zoneId, ...scope }
      : { ...(ids?.length ? { id: { in: ids } } : {}), ...scope };
    const recipients = target === 'drivers'
      ? await this.prisma.driver.findMany({ where: selection, select: { id: true, fcmToken: true } })
      : await this.prisma.restaurant.findMany({ where: selection, select: { id: true, fcmToken: true } });
    if (target !== 'zone_restaurants' && ids?.length && recipients.length !== new Set(ids).size) {
      throw new NotFoundException('بعض الحسابات غير موجودة ضمن نطاق صلاحياتك');
    }

    // Send to account rooms selected within the admin's scope.
    // Event name and payload remain compatible with the published mobile apps.
    const roomType = target === 'drivers' ? 'driver' : 'restaurant';
    for (const recipient of recipients) {
      this.eventsGateway.notifyCustomNotification(`${roomType}:${recipient.id}`, { title, body });
    }

    // 2. Firebase Push uses exactly the same scoped recipient list.
    if (this.firebaseInitialized) {
      try {
        const tokens = [...new Set(recipients.map(r => r.fcmToken).filter((token): token is string => !!token?.trim()))];

        // تحويل المسار النسبي لرابط مطلق ليعمل الإشعار بالصورة على الهاتف
        let formattedImageUrl = imageUrl;
        if (formattedImageUrl && !formattedImageUrl.startsWith('http')) {
          const cleanPath = formattedImageUrl.startsWith('/') ? formattedImageUrl.slice(1) : formattedImageUrl;
          formattedImageUrl = `https://teamsanad.com/${cleanPath}`;
        }

        if (tokens.length > 0) {
          this.logger.log(`Sending Firebase multicast to ${tokens.length} tokens. Image: ${formattedImageUrl}`);
          for (let offset = 0; offset < tokens.length; offset += 500) {
          const batch = tokens.slice(offset, offset + 500);
          const response = await getMessaging(this.firebaseApp!).sendEachForMulticast({
            tokens: batch,
            notification: {
              title,
              body,
              ...(formattedImageUrl ? { imageUrl: formattedImageUrl } : {}),
            },
            android: {
              priority: 'high',
              notification: {
                sound: 'default',
                priority: 'high',
                channelId: 'alsnd_channel',
                ...(formattedImageUrl ? { imageUrl: formattedImageUrl } : {}),
              },
            },
            apns: {
              payload: { aps: { sound: 'default', badge: 1 } },
              fcmOptions: { ...(formattedImageUrl ? { imageUrl: formattedImageUrl } : {}) },
            },
          });
          this.logger.log(`Firebase multicast success: ${response.successCount}, failure: ${response.failureCount}`);
          if (response.failureCount > 0) {
            const cleanupPromises: Promise<void>[] = [];
            response.responses.forEach((resp, idx) => {
              if (!resp.success) {
                const errMsg = resp.error?.message || '';
                this.logger.error(`Token failed: ${batch[idx].slice(0, 25)}... - Error: ${errMsg}`);
                if (errMsg.includes('NotRegistered') || errMsg.includes('UNREGISTERED') || errMsg.includes('registration-token-not-registered')) {
                  cleanupPromises.push(this.clearInvalidToken(batch[idx]));
                }
              }
            });
            if (cleanupPromises.length > 0) await Promise.all(cleanupPromises);
          }
          }

        } else {
          this.logger.log('No valid FCM tokens found for target');
        }
      } catch (fcmError) {
        this.logger.error('Error sending FCM multicast notification:', fcmError.message);
      }
    } else {
      this.logger.warn('Firebase Admin SDK is not initialized. Skipping push notification.');
    }

    return { success: true, timestamp: new Date().toISOString() };
  }
}
