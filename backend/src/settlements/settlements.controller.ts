import { Permissions } from '../common/decorators/permissions.decorator';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import {
  Controller, Get, Post, Body, Req, UseGuards, ForbiddenException,
} from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@Controller('settlements')
@UseGuards(RolesGuard)
export class SettlementsController {
  constructor(private settlementsService: SettlementsService) {}

  // ──── Super Admin فقط: جلب كشف الذمم والعمليات الجارية لجميع مشرفي المحافظات ────
  @Get('supervisors')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  getSupervisorsBalances(@Req() req: any) {
    if (!req.user.isSuperAdmin) {
      throw new ForbiddenException('هذه الصلاحية محجوزة للـ Super Admin فقط');
    }
    return this.settlementsService.getSupervisorsBalances();
  }

  // ──── مشرف المحافظة: جلب حساب الذمة المالية الجاري الخاص به وتفاصيل دورته ────
  @Get('my-balance')
  @Permissions({ resource: 'settlements', action: 'read' })
  @Roles('admin')
  getSupervisorBalance(@Req() req: any) {
    if (req.user.isSuperAdmin) {
      throw new ForbiddenException('هذه الواجهة مخصصة لمشرفي المحافظات فقط');
    }
    return this.settlementsService.getSupervisorBalance(req.user.id);
  }

  // ──── Super Admin فقط: إجراء تسوية مالية وتصفير (أو ترحيل دين) لمشرف معين ────
  @Post('settle')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  settleSupervisor(
    @Req() req: any,
    @Body() body: { adminId: string; amountPaid: number; notes?: string },
  ) {
    if (!req.user.isSuperAdmin) {
      throw new ForbiddenException('هذه الصلاحية محجوزة للـ Super Admin فقط');
    }
    return this.settlementsService.settleSupervisor(req.user.id, body);
  }

  // ──── مشرف المحافظة أو السوبر أدمن: تسجيل دفعة نقدية محصلة من مطعم (اشتراك أو عمولات) ────
  @Post('collect-restaurant-cash')
  @Permissions({ resource: 'settlements', action: 'create' })
  @Roles('admin')
  collectRestaurantCash(
    @Req() req: any,
    @Body() body: { restaurantId: string; amount: number; notes?: string },
  ) {
    return this.settlementsService.recordRestaurantPayment(req.user.id, body);
  }

  // ──── أرشيف الكشوفات والتسويات التاريخية المكتملة ────
  @Get('history')
  @Permissions({ resource: 'settlements', action: 'read' })
  @Roles('admin')
  getSettlementsHistory(@Req() req: any) {
    if (req.user.governorateId) {
      // مدير المحافظة يرى تاريخ تسوياته ودفعاته الخاصة فقط
      return this.settlementsService.getSettlementsHistory(req.user.id);
    }
    // السوبر أدمن يرى تاريخ تسويات كل المحافظات
    return this.settlementsService.getSettlementsHistory();
  }
}
