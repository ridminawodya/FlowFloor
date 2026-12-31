import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, Roles } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma.service.js';
import { forecast } from './forecast.js';

@Controller('warnings')
@UseGuards(AuthGuard)
export class WarningsController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @Roles('OWNER', 'SUPERVISOR')
  async warnings() {
    const [stages, orders] = await Promise.all([
      this.db.stage.findMany({ orderBy: { sequence: 'asc' } }),
      this.db.order.findMany({
        where: { status: 'OPEN' },
        include: { bundles: { include: { scans: { where: { active: true } } } } },
      }),
    ]);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
    const waiting = stages.map(() => 0);
    const rows = orders.map((order) => {
      const remaining = stages.map(() => 0);
      for (const bundle of order.bundles) {
        const done = new Set(bundle.scans.map((s) => s.stageId));
        const next = stages.findIndex((s) => !done.has(s.id));
        if (next >= 0) waiting[next] += bundle.quantity;
        stages.forEach((s, i) => { if (!done.has(s.id)) remaining[i] += bundle.quantity; });
      }
      return { id: order.id, dueDate: order.dueDate.toISOString().slice(0, 10), remaining };
    });
    const loads = stages
      .map((s, i) => ({ name: s.name, pieces: waiting[i], days: waiting[i] / s.dailyCapacity }))
      .sort((a, b) => b.days - a.days);
    return {
      bottleneck: loads[0]?.pieces ? loads[0] : null,
      orders: forecast(stages, rows, today).map((r) => {
        const order = orders.find((o) => o.id === r.id)!;
        return { ...r, code: order.code, buyer: order.buyer, dueDate: order.dueDate.toISOString().slice(0, 10) };
      }),
    };
  }
}
