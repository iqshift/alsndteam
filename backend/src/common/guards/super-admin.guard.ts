import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

// isSuperAdmin is derived from the stored account before the governorate view override.
export function isSuperAdmin(user: any): boolean {
  return user?.userType === 'admin' && user.role === 'admin' &&
    (user.isSuperAdmin === true || (user.isSuperAdmin === undefined && user.governorateId === null));
}

@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (!isSuperAdmin(context.switchToHttp().getRequest().user)) {
      throw new ForbiddenException('هذه الصلاحية للسوبر أدمن فقط');
    }
    return true;
  }
}

@Injectable()
export class AdminManagerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest().user;
    if (user?.userType !== 'admin' || user.role !== 'admin') {
      throw new ForbiddenException('هذه الصلاحية لمدير النظام أو مدير المحافظة فقط');
    }
    return true;
  }
}
