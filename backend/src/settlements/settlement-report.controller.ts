import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { SettlementReportFilter, SettlementReportService } from './settlement-report.service';

@Controller('settlements/reports')
@Roles('admin')
@UseGuards(SuperAdminGuard)
export class SettlementReportController {
  constructor(private readonly reports: SettlementReportService) {}

  @Get('summary')
  summary(@Query() filter: SettlementReportFilter) { return this.reports.summary(filter); }

  @Get('ledger')
  ledger(@Query() filter: SettlementReportFilter) { return this.reports.ledger(filter); }

  @Get('ledger.csv')
  async exportLedger(@Query() filter: SettlementReportFilter, @Res() res: Response) {
    const { rows } = await this.reports.ledger(filter, true);
    const fields = ['kind','reference','occurredAt','governorateName','sourceName','amount'];
    this.sendCsv(res, 'settlement-ledger.csv', fields, rows);
  }

  @Get('archive')
  archive(@Query() filter: SettlementReportFilter) { return this.reports.archive(filter); }

  @Get('archive.csv')
  async export(@Query() filter: SettlementReportFilter, @Res() res: Response) {
    const { rows } = await this.reports.archive(filter, true);
    const fields = ['settlementNumber','governorateName','supervisorName','supervisorPhone','receiverName','amountDue','amountPaid','debtCarriedForward','cardSalesVolume','manualRechargeVolume','restaurantFeesVolume','createdAt','notes'];
    const records = rows.map(row => ({ ...row,
      governorateName: row.governorate?.name, supervisorName: row.admin?.name,
      supervisorPhone: row.admin?.phone, receiverName: row.superAdmin?.name }));
    this.sendCsv(res, 'settlement-archive.csv', fields, records);
  }

  private sendCsv(res: Response, filename: string, fields: string[], records: Record<string, unknown>[]) {
    const quote = (value: unknown) => {
      let text = value instanceof Date ? value.toISOString() : String(value ?? '');
      if (/^\s*[=+@-]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g,'""') + '"';
    };
    const csv = '\uFEFF' + fields.map(quote).join(',') + '\r\n' + records.map(row => fields.map(key => quote(row[key])).join(',')).join('\r\n');
    res.setHeader('Content-Type','text/csv; charset=utf-8');
    res.setHeader('Content-Disposition',`attachment; filename="${filename}"`);
    res.send(csv);
  }
}
