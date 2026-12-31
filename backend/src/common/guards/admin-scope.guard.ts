import { BadRequestException, CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { ADMIN_SCOPE_KEY, AdminScopeResource } from '../decorators/admin-scope.decorator';

@Injectable()
export class AdminScopeGuard implements CanActivate {
  constructor(private reflector: Reflector, private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const resources = this.reflector.getAllAndOverride<AdminScopeResource[]>(ADMIN_SCOPE_KEY, [
      context.getHandler(), context.getClass(),
    ]);
    if (!resources) return true;
    const req = context.switchToHttp().getRequest();
    if (req.user?.userType !== 'admin') throw new ForbiddenException();
    for (const resource of resources) {
      const [arrayKey, itemKey] = resource.key.split('[].');
      const value = req[resource.source]?.[arrayKey];
      if (resource.optional && (value === undefined || value === null || value === '')) continue;
      if (itemKey && !Array.isArray(value)) throw new BadRequestException('قائمة الموارد غير صالحة');
      const ids = itemKey ? value.map((item: any) => item?.[itemKey]) : [value];
      if (ids.some((id: any) => typeof id !== 'string' || !id.trim())) {
        throw new BadRequestException('معرف المورد غير صالح');
      }
      const uniqueIds = [...new Set<string>(ids)];
      if (!uniqueIds.length) continue;
      // Scope applies to the selected governorate even for a super admin viewing it.
      const count = await (this.prisma[resource.model] as any).count({
        where: { id: { in: uniqueIds }, ...(req.user.governorateId ? { governorateId: req.user.governorateId } : {}) },
      });
      if (count !== uniqueIds.length) throw new NotFoundException('المورد غير موجود ضمن نطاق صلاحياتك');
    }
    return true;
  }
}
