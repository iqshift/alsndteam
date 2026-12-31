import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface SettlementReportFilter {
  year?: string;
  month?: string;
  governorateId?: string;
  page?: string;
}

@Injectable()
export class SettlementReportService {
  constructor(private readonly prisma: PrismaService) {}

  private parse(filter: SettlementReportFilter) {
    const yearText = filter.year || String(new Date(Date.now() + 3 * 60 * 60 * 1000).getUTCFullYear());
    if (!/^\d{4}$/.test(yearText)) throw new BadRequestException('السنة غير صالحة');
    const year = Number(yearText);
    if (year < 2000 || year > 2200) throw new BadRequestException('السنة غير صالحة');
    const monthText = filter.month || '';
    if (monthText && (!/^\d{1,2}$/.test(monthText) || Number(monthText) < 1 || Number(monthText) > 12)) {
      throw new BadRequestException('الشهر غير صالح');
    }
    const month = monthText ? Number(monthText) : null;
    const start = new Date(Date.UTC(year, month ? month - 1 : 0, 1, -3));
    const end = new Date(Date.UTC(month === 12 ? year + 1 : year, month ? month % 12 : 0, 1, -3));
    const governorateId = filter.governorateId && filter.governorateId !== 'all' ? filter.governorateId : null;
    if (governorateId && !/^[\w-]{1,64}$/.test(governorateId)) throw new BadRequestException('المحافظة غير صالحة');
    const page = Number(filter.page || 1);
    if (!Number.isInteger(page) || page < 1 || page > 100000) throw new BadRequestException('رقم الصفحة غير صالح');
    return { year, month, start, end, governorateId, page };
  }

  private movements(start: Date, end: Date) {
    return Prisma.sql`
      SELECT 'recharge'::text AS kind, w.id AS id, e.governorate_id AS governorate_id,
        g.name AS governorate_name, w.created_at AS occurred_at, w.amount AS amount,
        c.code AS reference, e.name AS source_name
      FROM wallet_transactions w
      JOIN recharge_codes c ON c.id = w.recharge_code_id
      JOIN employees e ON e.id = c.created_by_employee_id
      LEFT JOIN governorates g ON g.id = e.governorate_id
      WHERE w.type = 'recharge' AND c.is_used = true AND w.created_at >= ${start} AND w.created_at < ${end}
      UNION ALL
      SELECT 'subscription'::text, s.id, r.governorate_id, g.name, s.created_at, s.amount,
        s.id, r.name
      FROM restaurant_subscriptions s
      JOIN restaurants r ON r.id = s.restaurant_id
      LEFT JOIN governorates g ON g.id = r.governorate_id
      WHERE s.created_at >= ${start} AND s.created_at < ${end}
      UNION ALL
      SELECT 'settlement'::text, s.id, s.governorate_id, g.name, s.created_at,
        -s.amount_paid, s.settlement_number, a.name
      FROM governorate_settlements s
      JOIN admins a ON a.id = s.admin_id
      LEFT JOIN governorates g ON g.id = s.governorate_id
      WHERE s.created_at >= ${start} AND s.created_at < ${end}`;
  }

  async summary(filter: SettlementReportFilter) {
    const { start, end, governorateId, year, month } = this.parse(filter);
    const rows = await this.prisma.$queryRaw<any[]>(Prisma.sql`
      WITH movements AS (${this.movements(start, end)})
      SELECT governorate_id AS "governorateId", COALESCE(MAX(governorate_name),'غير منسوب') AS "governorateName",
        to_char(occurred_at + interval '3 hours','YYYY-MM') AS month,
        COALESCE(SUM(amount) FILTER (WHERE kind='recharge'),0)::text AS recharge,
        COALESCE(SUM(amount) FILTER (WHERE kind='subscription'),0)::text AS subscriptions,
        COALESCE(-SUM(amount) FILTER (WHERE kind='settlement'),0)::text AS paid,
        COUNT(*)::int AS count
      FROM movements WHERE (${governorateId}::text IS NULL OR governorate_id=${governorateId})
      GROUP BY governorate_id, month ORDER BY month DESC, "governorateName"`);
    return { year, month, rows, timezone: 'Asia/Baghdad',
      definition: 'Used recharge transactions and restaurant subscription fees; settlement payments shown separately. Not net profit.' };
  }

  async ledger(filter: SettlementReportFilter, exportAll = false) {
    const { start, end, governorateId, page } = this.parse(filter);
    const rows = await this.prisma.$queryRaw<any[]>(Prisma.sql`
      WITH movements AS (${this.movements(start, end)})
      SELECT kind,id,governorate_id AS "governorateId",COALESCE(governorate_name,'غير منسوب') AS "governorateName",
        occurred_at AS "occurredAt",amount::text,reference,source_name AS "sourceName"
      FROM movements WHERE (${governorateId}::text IS NULL OR governorate_id=${governorateId})
      ORDER BY occurred_at DESC,id DESC LIMIT ${exportAll ? 5001 : 51} OFFSET ${exportAll ? 0 : (page - 1) * 50}`);
    if (exportAll && rows.length > 5000) throw new BadRequestException('سجل الحركات يتجاوز 5000 حركة؛ حدد شهراً أو محافظة لتصديره كاملاً');
    return { rows: exportAll ? rows : rows.slice(0, 50), hasMore: !exportAll && rows.length > 50, page };
  }

  async archive(filter: SettlementReportFilter, exportAll = false) {
    const { start, end, governorateId, page } = this.parse(filter);
    const where: Prisma.GovernorateSettlementWhereInput = {
      createdAt: { gte: start, lt: end },
      ...(governorateId ? { governorateId } : {}),
    };
    const rows = await this.prisma.governorateSettlement.findMany({
      where,
      include: { governorate: { select: { name: true } }, admin: { select: { name: true, phone: true } },
        superAdmin: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: exportAll ? 0 : (page - 1) * 50,
      take: exportAll ? 5001 : 51,
    });
    if (exportAll && rows.length > 5000) throw new BadRequestException('التقرير يتجاوز 5000 كشف؛ حدد شهراً أو محافظة لتصديره كاملاً');
    return { rows: exportAll ? rows : rows.slice(0, 50), hasMore: !exportAll && rows.length > 50, page };
  }
}
