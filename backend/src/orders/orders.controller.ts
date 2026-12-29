import { AdminScope } from '../common/decorators/admin-scope.decorator';
import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { DispatchService } from '../dispatch/dispatch.service';
import { CreateOrderDto, UpdateOrderStatusDto, BroadcastResponseDto } from './dto/orders.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { UuidParam } from '../common/decorators/uuid.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';

@Controller('orders')
@UseGuards(RolesGuard)
export class OrdersController {
  constructor(
    private ordersService: OrdersService,
    private dispatchService: DispatchService,
  ) {}

  // ─── Admin endpoints (اللمسارات الثابتة للأدمن - توضع في البداية لمنع المسارات العامة) ───
  @Get('admin')
  @Roles('admin')
  @Permissions({ resource: 'orders', action: 'read' })
  getAllOrders(@Req() req: any) {
    const govId = req.user?.governorateId ?? null;
    return this.ordersService.getAllOrders({ governorateId: govId });
  }

  @Get('admin/page')
  @Roles('admin')
  @Permissions({ resource: 'orders', action: 'read' })
  getOrdersPage(
    @Req() req: any,
    @Query('page') page?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('date') date?: string,
  ) {
    return this.ordersService.getAdminOrdersPage({
      governorateId: req.user?.governorateId ?? null,
      page: Number(page) || 1,
      status,
      search,
      date,
    });
  }

  @Get('admin/:id')
  @AdminScope({ model: 'order', source: 'params', key: 'id' })
  @Roles('admin')
  @Permissions({ resource: 'orders', action: 'read' })
  getAdminOrder(@Req() req: any, @UuidParam('id') id: string) {
    return this.ordersService.getAdminOrder(id, req.user?.governorateId ?? null);
  }

  @Post('admin/assign')
  @AdminScope({ model: 'order', source: 'body', key: 'orderId' }, { model: 'driver', source: 'body', key: 'driverId' })
  @Roles('admin')
  @Permissions({ resource: 'orders', action: 'update' })
  manuallyAssign(
    @CurrentUser() user: any,
    @Body() body: { orderId: string; driverId: string },
  ) {
    return this.ordersService.manuallyAssign(body.orderId, body.driverId, user.id);
  }

  @Post('admin/transfer')
  @AdminScope({ model: 'order', source: 'body', key: 'orderId' }, { model: 'driver', source: 'body', key: 'driverId' })
  @Roles('admin')
  @Permissions({ resource: 'orders', action: 'update' })
  transferOrder(
    @CurrentUser() user: any,
    @Body() body: { orderId: string; driverId: string },
  ) {
    return this.ordersService.transferOrder(body.orderId, body.driverId, user.id);
  }

  @Post('admin/retry-broadcast')
  @AdminScope({ model: 'order', source: 'body', key: 'orderId' })
  @Roles('admin')
  @Permissions({ resource: 'orders', action: 'update' })
  async retryBroadcast(@Body() body: { orderId: string }) {
    await this.dispatchService.broadcastOrder(body.orderId, 1);
    return { message: 'Broadcast retry triggered', orderId: body.orderId };
  }

  @Post('admin/cancel')
  @AdminScope({ model: 'order', source: 'body', key: 'orderId' })
  @Roles('admin')
  @Permissions({ resource: 'orders', action: 'update' })
  adminCancelOrder(
    @CurrentUser() user: any,
    @Body() body: { orderId: string },
  ) {
    return this.ordersService.adminCancelOrder(body.orderId, user.id);
  }

  // ─── Restaurant static endpoints ───
  @Post()
  @Roles('restaurant')
  createOrder(@CurrentUser() user: any, @Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(user.id, dto);
  }

  @Get('restaurant')
  @Roles('restaurant')
  getRestaurantOrders(@CurrentUser() user: any) {
    return this.ordersService.getRestaurantOrders(user.id);
  }

  // ─── Driver static endpoints ───
  @Get('driver')
  @Roles('driver')
  getDriverOrders(@CurrentUser() user: any) {
    return this.ordersService.getDriverOrders(user.id);
  }

  @Get('driver/broadcasts')
  @Roles('driver')
  getDriverBroadcasts(@CurrentUser() user: any) {
    return this.ordersService.getDriverBroadcasts(user.id);
  }

  @Post('driver/accept')
  @Roles('driver')
  acceptOrder(@CurrentUser() user: any, @Body() dto: BroadcastResponseDto) {
    return this.ordersService.acceptOrder(user.id, dto.orderId);
  }

  @Post('driver/reject')
  @Roles('driver')
  rejectOrder(@CurrentUser() user: any, @Body() dto: BroadcastResponseDto) {
    return this.ordersService.rejectOrder(user.id, dto.orderId);
  }

  // ─── Parameterized / Wildcard endpoints (توضع في النهاية) ───
  @Post(':id/cancel')
  @Roles('restaurant')
  cancelOrder(@CurrentUser() user: any, @UuidParam('id') id: string) {
    return this.ordersService.cancelOrder(user.id, id);
  }

  @Patch('driver/:id/status')
  @Roles('driver')
  updateStatus(
    @UuidParam('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateOrderStatus(id, user.id, dto.status);
  }
}
