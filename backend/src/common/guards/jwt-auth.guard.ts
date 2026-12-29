import { Injectable, ExecutionContext, BadRequestException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    const result = (await super.canActivate(context)) as boolean;
    if (result) {
      const req = context.switchToHttp().getRequest();
      const user = req.user;
      if (user && user.userType === 'admin') {
        user.isSuperAdmin = user.role === 'admin' && user.governorateId === null;
        const overrideGov = req.headers['x-override-governorate-id'];
        if (user.isSuperAdmin) {
          if (req.headers['x-governorate-view'] === 'true') {
            if (typeof overrideGov !== 'string' || !overrideGov || overrideGov === 'all') {
              throw new BadRequestException('يجب تحديد محافظة للمنظار');
            }
            const governorate = await this.prisma.governorate.findUnique({ where: { id: overrideGov } });
            if (!governorate) throw new BadRequestException('المحافظة غير موجودة');
            user.governorateId = governorate.id;
            user.isSuperAdmin = false;
            return result;
          }
          if (overrideGov && overrideGov !== 'all') {
            if (overrideGov.length <= 5) {
              const gov = await this.prisma.governorate.findFirst({ where: { code: overrideGov } });
              user.governorateId = gov ? gov.id : overrideGov;
            } else {
              user.governorateId = overrideGov;
            }
          } else if (overrideGov === 'all') {
            user.governorateId = null;
          }
        }
      }
    }
    return result;
  }
}
