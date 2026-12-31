import { Permissions } from '../common/decorators/permissions.decorator';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import {
  Controller, Get, Post, Put, Delete, Body, Param, Req,
  UseGuards, ForbiddenException,
} from '@nestjs/common';
import { GovernoratesService } from './governorates.service';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';

@Controller('governorates')
@UseGuards(RolesGuard)
export class GovernoratesController {
  constructor(private governoratesService: GovernoratesService) {}

  // ──── مسار عام لتطبيقات الهاتف لجلب قائمة المحافظات المدعومة ────
  @Public()
  @Get('public')
  findPublicList() {
    return this.governoratesService.findPublicList();
  }

  // ──── Super Admin فقط: إنشاء محافظة جديدة ────
  @Post()
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  create(@Req() req: any, @Body() body: { name: string; code: string; lat: number; lng: number; supportPhone?: string }) {
    // يُسمح فقط للـ Super Admin (governorateId == null)
    if (req.user.governorateId) {
      throw new ForbiddenException('مدراء المحافظات لا يمكنهم إنشاء محافظات جديدة');
    }
    return this.governoratesService.create(body);
  }

  // ──── Super Admin: قائمة كل المحافظات مع إحصائياتها ────
  @Get()
  @Permissions({ resource: 'zones', action: 'read' })
  @Roles('admin')
  findAll(@Req() req: any) {
    if (req.user.isSuperAdmin) {
      return this.governoratesService.findAll();
    }
    if (req.user.governorateId) {
      // مدير المحافظة يرى محافظته فقط
      return this.governoratesService.findOne(req.user.governorateId);
    }
    return this.governoratesService.findAll();
  }

  // ──── Super Admin & مدير المحافظة: إحصائيات للوحة التحكم ────
  @Get('dashboard-stats')
  @Permissions({ resource: 'zones', action: 'read' })
  @Roles('admin')
  getDashboardStats(@Req() req: any) {
    // مدير المحافظة يرى إحصائيات محافظته فقط
    // Super Admin (governorateId=null) يرى كل العراق
    return this.governoratesService.getDashboardStats(req.user.governorateId ?? null);
  }

  // ──── Super Admin فقط: هجرة البيانات القديمة ────
  @Post('migrate-existing')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  migrateExisting(@Req() req: any) {
    if (req.user.governorateId) {
      throw new ForbiddenException('عملية محجوزة للـ Super Admin فقط');
    }
    return this.governoratesService.migrateExistingDataToGovernorates();
  }

  @Post('migrate-all-to-baghdad')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  migrateAllToBaghdad() {
    return this.governoratesService.assignAllDataToBaghdad();
  }

  // ──── Super Admin فقط: تعيين مدير لمحافظة معينة ────
  @Put('assign-admin/:adminId')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  assignAdmin(
    @Req() req: any,
    @Param('adminId') adminId: string,
    @Body() body: { governorateId: string | null },
  ) {
    if (req.user.governorateId) {
      throw new ForbiddenException('تعيين المدراء محجوز للـ Super Admin فقط');
    }
    return this.governoratesService.assignAdminToGovernorate(adminId, body.governorateId);
  }

  // ──── جلب محافظة واحدة ────
  @Get(':id')
  @Permissions({ resource: 'zones', action: 'read' })
  @Roles('admin')
  findOne(@Req() req: any, @Param('id') id: string) {
    // مدير المحافظة لا يمكنه الاطلاع على بيانات محافظة أخرى
    if (req.user.governorateId && req.user.governorateId !== id) {
      throw new ForbiddenException('لا يمكنك الاطلاع على بيانات محافظة أخرى');
    }
    return this.governoratesService.findOne(id);
  }

  // ──── Super Admin & مدير المحافظة: تحديث محافظة ────
  @Put(':id')
  @Permissions({ resource: 'zones', action: 'update' })
  @Roles('admin')
  update(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      code?: string;
      lat?: number;
      lng?: number;
      supportPhone?: string;
      maxSearchDuration?: number;
      maxSearchRadius?: number;
      driverDecisionDuration?: number;
      driverDeduction?: number;
      restaurantCommission?: number;
      isActive?: boolean;
    },
  ) {
    if (req.user.governorateId && req.user.governorateId !== id) {
      throw new ForbiddenException('لا يمكنك تعديل بيانات محافظة أخرى');
    }
    return this.governoratesService.update(id, body);
  }

  // ──── Super Admin فقط: تصدير النسخة الاحتياطية لبيانات المحافظة ────
  @Get(':id/export-backup')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  exportBackup(@Req() req: any, @Param('id') id: string) {
    if (req.user.governorateId) {
      throw new ForbiddenException('تصدير نسخ المحافظة محجوز للـ Super Admin فقط');
    }
    return this.governoratesService.exportGovernorateBackup(id);
  }

  // ──── Super Admin فقط: حذف محافظة بكلمة المرور ────
  @Delete(':id')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  delete(@Req() req: any, @Param('id') id: string, @Body() body: { passwordConfirm: string }) {
    if (req.user.governorateId) {
      throw new ForbiddenException('حذف المحافظات محجوز للـ Super Admin فقط');
    }
    return this.governoratesService.delete(id, req.user.id, body.passwordConfirm);
  }
}
