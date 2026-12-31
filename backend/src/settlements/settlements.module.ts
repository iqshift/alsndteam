import { Module } from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import { SettlementsController } from './settlements.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SettlementReportController } from './settlement-report.controller';
import { SettlementReportService } from './settlement-report.service';

@Module({
  imports: [PrismaModule],
  controllers: [SettlementsController, SettlementReportController],
  providers: [SettlementsService, SettlementReportService],
  exports: [SettlementsService],
})
export class SettlementsModule {}
