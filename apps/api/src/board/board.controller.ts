import { randomUUID } from 'node:crypto';
import {
  Body, ConflictException, Controller, Get, HttpCode, Param, ParseUUIDPipe,
  Post, Req, UseGuards,
} from '@nestjs/common';
import { AuthGuard, Roles, type AuthedRequest } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma.service.js';
import { BoardGateway } from './board.gateway.js';

@Controller()
@UseGuards(AuthGuard)
export class BoardController {
  constructor(
    private readonly db: PrismaService,
    private readonly gateway: BoardGateway,
  ) {}

  private async load() {
    const [stages, orders] = await Promise.all([
      this.db.stage.findMany({ orderBy: { sequence: 'asc' } }),
      this.db.order.findMany({
        where: { status: 'OPEN' },
        orderBy: { dueDate: 'asc' },
        include: {
          bundles: {
            orderBy: { qrCode: 'asc' },
            include: { scans: { where: { active: true }, select: { stageId: true } } },
          },
        },
      }),
    ]);
    return { stages, orders };
  }

  // A bundle waits at the first stage that has no scan for it.
  @Get('board')
  async board(@Req() req: AuthedRequest) {
    const { stages, orders } = await this.load();
    // Workers receive only their own stage and the work waiting there.
    const worker = req.user.role === 'WORKER';
    const own = req.user.stage?.id;
    const visible = worker ? stages.filter((s) => s.id === own) : stages;
    const rows = orders.map((order) => {
        const waiting: Record<number, number> = {};
        let steps = 0;
        let packed = 0;
        for (const bundle of order.bundles) {
          const done = new Set(bundle.scans.map((s) => s.stageId));
          steps += done.size;
          const next = stages.find((s) => !done.has(s.id));
          if (next) waiting[next.id] = (waiting[next.id] ?? 0) + 1;
          else packed++;
        }
        const total = order.bundles.length * stages.length;
        const common = {
          id: order.id,
          code: order.code,
          buyer: order.buyer,
          style: order.style,
          dueDate: order.dueDate.toISOString().slice(0, 10),
        };
        if (worker) {
          const mine = own && waiting[own];
          return { ...common, waiting: mine ? { [own]: mine } : {} };
        }
        return {
          ...common,
          bundles: order.bundles.length,
          packed,
          progress: total ? Math.round((steps / total) * 100) : 0,
          waiting,
        };
      });
    return {
      stages: visible.map(({ id, name }) => ({ id, name })),
      orders: worker ? rows.filter((o) => Object.keys(o.waiting).length) : rows,
    };
  }

  @Post('orders/:id/stages/:stageId/advance')
  @HttpCode(204)
  @Roles('OWNER', 'SUPERVISOR')
  async advance(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stageId') stageId: string,
    @Req() req: AuthedRequest,
  ) {
    const { stages, orders } = await this.load();
    const bundle = orders
      .find((o) => o.id === id)
      ?.bundles.find((b) => {
        const done = new Set(b.scans.map((s) => s.stageId));
        return stages.find((s) => !done.has(s.id))?.id === Number(stageId);
      });
    if (!bundle) throw new ConflictException('No bundle is waiting there now');

    try {
      await this.db.scanEvent.create({
        data: {
          id: randomUUID(),
          bundleId: bundle.id,
          stageId: Number(stageId),
          userId: req.user.id,
          scannedAt: new Date(),
        },
      });
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      throw new ConflictException('Someone else just completed that bundle');
    }
    this.gateway.changed();
  }
}
