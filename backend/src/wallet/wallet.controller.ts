import { AdminScope } from '../common/decorators/admin-scope.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { Controller, Get, Post, Body, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@Controller('wallet')
@UseGuards(RolesGuard)
export class WalletController {
  constructor(private walletService: WalletService) {}

  @Get('balance')
  @Roles('driver')
  getBalance(@CurrentUser() user: any) {
    return this.walletService.getBalance(user.id);
  }

  @Post('recharge')
  @Roles('driver')
  recharge(@CurrentUser() user: any, @Body() body: { code: string }) {
    return this.walletService.recharge(user.id, body.code);
  }

  @Get('transactions')
  @Roles('driver')
  getTransactions(@CurrentUser() user: any) {
    return this.walletService.getTransactions(user.id);
  }

  @Post('admin/codes')
  @UseGuards(SuperAdminGuard)
  @Roles('admin')
  generateCodes(
    @CurrentUser() user: any,
    @Body() body: { value: number; count: number },
  ) {
    if (user.governorateId && !user.isSuperAdmin) {
      throw new ForbiddenException('إنشاء الكروت المباشرة محصور بمدير النظام الرئيسي (Super Admin) فقط. يتم إنشاء البطاقات عبر الوكلاء المعتمدين.');
    }
    return this.walletService.generateCodes(user.id, body);
  }

  @Get('admin/codes')
  @Permissions({ resource: 'wallet', action: 'read' })
  @Roles('admin')
  getAllCodes(@Req() req: any) {
    const govId = req.user?.governorateId ?? null;
    return this.walletService.getAllCodes(govId);
  }

  @Get('admin/drivers')
  @Permissions({ resource: 'wallet', action: 'read' })
  @Roles('admin')
  getDriverWallets(@Req() req: any) {
    const govId = req.user?.governorateId ?? null;
    return this.walletService.getDriverWallets(govId);
  }

  @Post('admin/reward')
  @AdminScope({ model: 'driver', source: 'body', key: 'driverId' })
  @Permissions({ resource: 'wallet', action: 'update' })
  @Roles('admin')
  rewardDriver(
    @CurrentUser() user: any,
    @Body() body: { driverId: string; amount: number; message: string; denomination?: number },
  ) {
    return this.walletService.rewardDriver(user.id, body);
  }
}
