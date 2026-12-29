import { Permissions } from '../common/decorators/permissions.decorator';
import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@Controller('employees')
@UseGuards(RolesGuard)
export class EmployeesController {
  constructor(private employeesService: EmployeesService) {}

  // ═══════ Admin Routes ═══════

  @Post('admin')
  @Permissions({ resource: 'rechargeAgents', action: 'create' })
  @Roles('admin')
  createEmployee(@Req() req: any, @Body() body: { name: string; phone: string; password: string; governorateId?: string | null }) {
    const govId = req.user?.governorateId || body.governorateId;
    return this.employeesService.createEmployee({ ...body, governorateId: govId });
  }

  @Get('admin')
  @Permissions({ resource: 'rechargeAgents', action: 'read' })
  @Roles('admin')
  getAllEmployees(@Req() req: any) {
    const govId = req.user?.governorateId ?? null;
    return this.employeesService.getAllEmployees(govId);
  }

  @Get('admin/reports/summary')
  @Permissions({ resource: 'rechargeAgents', action: 'read' })
  @Roles('admin')
  getSummaryReport(@Req() req: any, @Query('period') period: 'daily' | 'weekly' | 'monthly' = 'daily') {
    const govId = req.user?.governorateId ?? null;
    return this.employeesService.getAllEmployeesReport(period, govId);
  }

  @Get('admin/:id')
  @Permissions({ resource: 'rechargeAgents', action: 'read' })
  @Roles('admin')
  getEmployeeById(@Req() req: any, @Param('id') id: string) {
    const govId = req.user?.governorateId ?? null;
    return this.employeesService.getEmployeeById(id, govId);
  }

  @Get('admin/:id/report')
  @Permissions({ resource: 'rechargeAgents', action: 'read' })
  @Roles('admin')
  getEmployeeReport(
    @Req() req: any,
    @Param('id') id: string,
    @Query('period') period: 'daily' | 'weekly' | 'monthly' = 'daily',
  ) {
    const govId = req.user?.governorateId ?? null;
    return this.employeesService.getEmployeeReport(id, period, govId);
  }

  @Patch('admin/:id/status')
  @Permissions({ resource: 'rechargeAgents', action: 'update' })
  @Roles('admin')
  updateStatus(@Req() req: any, @Param('id') id: string, @Body() body: { status: string }) {
    const govId = req.user?.governorateId ?? null;
    return this.employeesService.updateEmployeeStatus(id, body.status, govId);
  }

  // ═══════ Employee Routes ═══════

  @Get('profile')
  @Roles('employee')
  getProfile(@CurrentUser() user: any) {
    return this.employeesService.getProfile(user.id);
  }

  @Post('codes')
  @Roles('employee')
  createCode(@CurrentUser() user: any, @Body() body: { value: number }) {
    return this.employeesService.createCode(user.id, body.value);
  }

  @Get('my-codes')
  @Roles('employee')
  getMyCodesToday(@CurrentUser() user: any) {
    return this.employeesService.getMyCodesToday(user.id);
  }
}
