import { Permissions } from '../common/decorators/permissions.decorator';
import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@Controller('audit')
@Permissions({ resource: 'audit', action: 'read' })
@UseGuards(RolesGuard)
@Roles('admin')
export class AuditController {
  constructor(private auditService: AuditService) {}

  @Get()
  findAll(
    @Req() req: any,
    @Query('action') action?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const govId = req.user?.governorateId ?? null;
    return this.auditService.findAll({ action, from, to, governorateId: govId });
  }
}
