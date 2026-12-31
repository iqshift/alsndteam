import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

@WebSocketGateway({
  cors: { origin: '*' },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  private readonly logger = new Logger(EventsGateway.name);

  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    if (client.data.adminOrdersExpiryTimer) clearTimeout(client.data.adminOrdersExpiryTimer);
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('join_admin_orders')
  async handleJoinAdminOrders(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { token?: string },
  ) {
    try {
      if (client.data.adminOrdersExpiryTimer) clearTimeout(client.data.adminOrdersExpiryTimer);
      if (client.data.adminOrdersRoom) await client.leave(client.data.adminOrdersRoom);
      client.data.adminOrdersRoom = null;
      if (typeof data?.token !== 'string') return { ok: false };
      const payload = this.jwt.verify<{ sub: string; userType: string; exp: number }>(data.token);
      if (payload.userType !== 'admin' || !payload.sub || !payload.exp) return { ok: false };

      const admin = await this.prisma.admin.findUnique({ where: { id: payload.sub } });
      if (!admin || (admin.role !== 'admin' && (admin.permissions as any)?.orders?.read !== true)) {
        return { ok: false };
      }
      if (admin.role !== 'admin' && !admin.governorateId) return { ok: false };

      const room = admin.governorateId ? `admin_orders:${admin.governorateId}` : 'admin_orders:all';
      await client.join(room);
      client.data.adminOrdersRoom = room;

      const expiresInMs = Math.max(0, payload.exp * 1000 - Date.now());
      client.data.adminOrdersExpiryTimer = setTimeout(() => {
        client.leave(room);
        client.data.adminOrdersRoom = null;
        client.emit('admin_orders_auth_expired');
      }, expiresInMs);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  // ─── Join Order Room ───
  @SubscribeMessage('join_order')
  handleJoinOrder(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { orderId: string },
  ) {
    client.join(`order:${data.orderId}`);
    this.logger.log(`Client ${client.id} joined order:${data.orderId}`);
  }

  // ─── Join Restaurant Room ───
  @SubscribeMessage('join_restaurant')
  handleJoinRestaurant(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { restaurantId: string },
  ) {
    client.join(`restaurant:${data.restaurantId}`);
    client.join('restaurants_global');
    this.logger.log(`Client ${client.id} joined restaurant:${data.restaurantId} and restaurants_global`);
  }

  // ─── Join Driver Room (for receiving new orders) ───
  @SubscribeMessage('join_driver')
  async handleJoinDriver(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { driverId: string },
  ) {
    client.join(`driver:${data.driverId}`);
    client.join('drivers_global');
    this.logger.log(`Client ${client.id} joined driver:${data.driverId} and drivers_global`);

    try {
      const activeBroadcasts = await this.prisma.orderBroadcast.findMany({
        where: {
          driverId: data.driverId,
          response: null,
          order: {
            status: 'searching_driver',
          },
        },
        include: {
          order: {
            include: {
              restaurant: { select: { name: true, businessType: true } },
            },
          },
        },
      });

      for (const b of activeBroadcasts) {
        client.emit('new_order', {
          orderId: b.orderId,
          restaurantName: b.order.restaurant.name,
          businessType: b.order.restaurant.businessType,
          deliveryPrice: Number(b.order.deliveryPrice),
          driverDeduction: Number(b.order.driverDeduction),
          restaurantCommission: Number(b.order.restaurantCommission),
          orderValue: Number(b.order.orderValue),
          customerAddress: b.order.customerAddress,
          tier: b.tier,
          decisionDuration: 30,
        });
      }
    } catch (err: any) {
      this.logger.error(`Failed to send active broadcasts to reconnected driver ${data.driverId}: ${err.message}`);
    }
  }

  // ─── Driver Location Update ───
  @SubscribeMessage('driver_location_update')
  async handleDriverLocation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { driverId: string; lat: number; lng: number },
  ) {
    // جلب السائق الحالي للتحقق من governorateId
    const currentDriver = await this.prisma.driver.findUnique({
      where: { id: data.driverId },
      select: { governorateId: true },
    });

    const updateData: any = {
      lat: data.lat,
      lng: data.lng,
      locationUpdatedAt: new Date(),
    };

    // إذا لم يكن لدى السائق محافظة مُحددة، نحددها تلقائياً من الإحداثيات
    if (!currentDriver?.governorateId) {
      const governorate = await this.resolveGovernorateFromCoords(data.lat, data.lng);
      if (governorate) {
        updateData.governorateId = governorate.id;
        this.logger.log(`Auto-assigned driver ${data.driverId} to governorate: ${governorate.name}`);
      }
    }

    await this.prisma.driver.update({
      where: { id: data.driverId },
      data: updateData,
    });

    // Broadcast to admin dashboard
    this.server.emit('driver_location_changed', {
      driverId: data.driverId,
      lat: data.lat,
      lng: data.lng,
    });
  }

  // ─── Helper: تحديد المحافظة من الإحداثيات ───
  private async resolveGovernorateFromCoords(lat: number, lng: number) {
    // حدود تقريبية للمحافظات العراقية الرئيسية
    const governorateBounds: { code: string; minLat: number; maxLat: number; minLng: number; maxLng: number }[] = [
      { code: 'BG', minLat: 33.0, maxLat: 33.7, minLng: 44.0, maxLng: 44.7 }, // بغداد
      { code: 'BS', minLat: 30.3, maxLat: 31.1, minLng: 46.8, maxLng: 47.9 }, // البصرة
      { code: 'NJ', minLat: 31.8, maxLat: 32.3, minLng: 44.1, maxLng: 44.6 }, // النجف
      { code: 'KR', minLat: 35.3, maxLat: 36.2, minLng: 43.8, maxLng: 44.6 }, // كركوك
      { code: 'AR', minLat: 35.8, maxLat: 36.5, minLng: 43.8, maxLng: 44.5 }, // أربيل
      { code: 'MO', minLat: 36.1, maxLat: 36.6, minLng: 42.8, maxLng: 43.5 }, // الموصل
      { code: 'AN', minLat: 33.3, maxLat: 34.1, minLng: 43.0, maxLng: 44.0 }, // الأنبار
      { code: 'DH', minLat: 36.5, maxLat: 37.4, minLng: 42.4, maxLng: 43.4 }, // دهوك
    ];

    // ابحث عن المحافظة بالحدود الجغرافية
    const matched = governorateBounds.find(
      (b) => lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng,
    );

    if (matched) {
      const gov = await this.prisma.governorate.findFirst({ where: { code: matched.code } });
      if (gov) return gov;
    }

    // إذا لم يُطابق أي حدود، ارجع أول محافظة متاحة (بغداد افتراضياً)
    return await this.prisma.governorate.findFirst({ orderBy: { createdAt: 'asc' } });
  }

  // ─── Emit: All Drivers Locations (for admin) ───
  async emitAllDriverLocations() {
    const drivers = await this.prisma.driver.findMany({
      where: { lat: { not: null }, lng: { not: null } },
      select: { id: true, name: true, phone: true, lat: true, lng: true, availabilityStatus: true, locationUpdatedAt: true },
    });
    return drivers;
  }

  // ─── Emit: Wallet Reward for Driver ───
  notifyDriverReward(driverId: string, data: { amount: number; message: string; denomination?: number }) {
    this.server.to(`driver:${driverId}`).emit('wallet_reward', data);
  }

  // ─── Emit: New Order for Driver ───
  notifyDriverNewOrder(driverId: string, orderData: any) {
    this.server.to(`driver:${driverId}`).emit('new_order', orderData);
  }

  notifyAdminOrderCreated(governorateId: string | null) {
    this.server.to('admin_orders:all').emit('admin_order_created');
    if (governorateId) {
      this.server.to(`admin_orders:${governorateId}`).emit('admin_order_created');
    }
  }

  private async notifyAdminOrderChanged(orderId: string) {
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { governorateId: true },
      });
      if (!order) return;
      this.server.to('admin_orders:all').emit('admin_order_changed');
      if (order.governorateId) {
        this.server.to(`admin_orders:${order.governorateId}`).emit('admin_order_changed');
      }
    } catch (error: any) {
      this.logger.warn(`Failed to notify admins about order ${orderId}: ${error.message}`);
    }
  }

  // ─── Emit: Order Accepted (notify all drivers in order room) ───
  notifyOrderAccepted(orderId: string, acceptedDriverId: string | null) {
    this.server.to(`order:${orderId}`).emit('order_accepted', {
      orderId,
      driverId: acceptedDriverId,
    });

    // Also notify all online drivers that the order is no longer available
    this.server.emit('order_no_longer_available', { orderId });
    if (acceptedDriverId) void this.notifyAdminOrderChanged(orderId);
  }

  // Reuse the events already handled by the released driver and restaurant apps.
  notifyOrderTransferred(orderId: string, previousDriverId: string, newDriverId: string, status: string) {
    const update = { orderId, status, timestamp: new Date().toISOString() };
    this.server.to(`driver:${previousDriverId}`).emit('order_status_update', update);
    this.server.to(`driver:${newDriverId}`).emit('order_status_update', update);
    this.server.to(`order:${orderId}`).emit('order_accepted', { orderId, driverId: newDriverId });
    void this.notifyAdminOrderChanged(orderId);
  }

  notifyDriverAssigned(orderId: string, driverId: string, status: string) {
    this.server.to(`driver:${driverId}`).emit('order_status_update', {
      orderId,
      status,
      timestamp: new Date().toISOString(),
    });
  }

  // ─── Emit: Order Status Update ───
  broadcastOrderStatus(orderId: string, status: string) {
    this.server.to(`order:${orderId}`).emit('order_status_update', {
      orderId,
      status,
      timestamp: new Date().toISOString(),
    });
    void this.notifyAdminOrderChanged(orderId);
  }

  // ─── Emit: Restaurant Account Approved ───
  notifyRestaurantApproved(restaurantId: string) {
    this.server.to(`restaurant:${restaurantId}`).emit('account_approved', {
      restaurantId,
      status: 'active',
    });
  }

  // ─── Emit: Restaurant Account Rejected ───
  notifyRestaurantRejected(restaurantId: string, reason: string) {
    this.server.to(`restaurant:${restaurantId}`).emit('account_rejected', {
      restaurantId,
      status: 'rejected',
      reason,
    });
  }

  // ─── Emit: Custom Notification ───
  notifyCustomNotification(targetRoom: string, data: { title: string; body: string }) {
    this.server.to(targetRoom).emit('custom_notification', data);
  }
}
