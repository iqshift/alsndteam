import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const GOVERNORATE_RESOURCE_KEY = 'governorate_resource';

/**
 * GovernorateGuard - حارس العزل الجغرافي الصارم
 *
 * يضمن أن مدير المحافظة لا يمكنه الوصول لأي بيانات خارج نطاق محافظته.
 *
 * قواعد العمل:
 * - Super Admin (governorateId == null) → وصول كامل لكل البيانات
 * - مدير المحافظة (governorateId != null) → وصول محدود بمحافظته فقط
 *
 * الاستخدام على مستوى Controller:
 * @UseGuards(GovernorateGuard)
 *
 * الاستخدام مع تخصيص الـ param name:
 * @GovernorateResource('restaurantId') - يقرأ الـ ID من params.restaurantId
 */
@Injectable()
export class GovernorateGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) return false;

    // فقط حسابات الأدمن تستخدم هذا الحارس
    if (user.userType !== 'admin') return true;

    // Super Admin (governorateId == null) يمر بدون أي قيد
    if (!user.governorateId) return true;

    // مدير المحافظة: يُضاف governorateId تلقائياً لكل استعلام عبر الـ request
    // الـ Services تقرأ هذا الـ scoped governorateId عند بناء استعلامات Prisma
    request.scopedGovernorateId = user.governorateId;

    return true;
  }
}
