import { Permissions } from '../common/decorators/permissions.decorator';
import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@Controller('reports')
  @Permissions({ resource: 'reports', action: 'read' })
@UseGuards(RolesGuard)
@Roles('admin')
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Get('summary')
  getSummary(
    @Req() req: any,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const govId = req.user?.governorateId ?? null;
    return this.reportsService.getSummary(from, to, govId);
  }

  @Get('drivers')
  getDriversReport(
    @Req() req: any,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const govId = req.user?.governorateId ?? null;
    return this.reportsService.getDriversReport(from, to, govId);
  }

  @Get('restaurants')
  getRestaurantsReport(
    @Req() req: any,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const govId = req.user?.governorateId ?? null;
    return this.reportsService.getRestaurantsReport(from, to, govId);
  }

  @Get('zones')
  getZonesReport(
    @Req() req: any,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    const govId = req.user?.governorateId ?? null;
    return this.reportsService.getZonesReport(from, to, govId);
  }

  @Get('platform-revenue')
  getPlatformRevenue(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('governorateId') governorateId?: string,
  ) {
    const userGovId = req.user?.governorateId ?? null;
    const effectiveGovId = userGovId || (governorateId && governorateId !== 'all' ? governorateId : null);
    return this.reportsService.getPlatformRevenue(from, to, effectiveGovId);
  }
}
