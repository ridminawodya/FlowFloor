import {
  BadRequestException, Body, ConflictException, Controller, Get, HttpCode,
  Param, ParseUUIDPipe, Post, UseGuards,
} from '@nestjs/common';
import { AuthGuard, Roles } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma.service.js';
import { BoardGateway } from './board.gateway.js';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The workshop's calendar day, not the server's.
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

function text(value: unknown, label: string) {
  const out = String(value ?? '').trim();
  if (!out || out.length > 60) throw new BadRequestException(`${label} must be 1 to 60 characters`);
  return out;
}

@Controller('orders')
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(
    private readonly db: PrismaService,
    private readonly gateway: BoardGateway,
  ) {}

  @Get()
  @Roles('OWNER')
  async list() {
    const [orders, stages] = await Promise.all([
      this.db.order.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { bundles: { include: { scans: { where: { active: true } } } } },
      }),
      this.db.stage.count(),
    ]);
    return orders.map((o) => ({
      id: o.id, code: o.code, buyer: o.buyer, style: o.style, quantity: o.quantity,
      status: o.status, dueDate: o.dueDate.toISOString().slice(0, 10),
      allPacked: o.bundles.every((b) => b.scans.length === stages),
    }));
  }

  @Post()
  @Roles('OWNER')
  async create(@Body() body: Record<string, unknown> | undefined) {
    const id = String(body?.id ?? '');
    if (!UUID.test(id)) throw new BadRequestException('Order is incomplete');
    // A retried request returns the order already saved.
    const saved = await this.db.order.findUnique({ where: { id }, include: { bundles: true } });
    if (saved) return { code: saved.code, bundles: saved.bundles.length };

    const buyer = text(body?.buyer, 'Buyer');
    const style = text(body?.style, 'Style');
    const colour = text(body?.colour, 'Colour');
    const due = String(body?.dueDate ?? '');
    const dueDate = new Date(`${due}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(dueDate.getTime())
      || dueDate.toISOString().slice(0, 10) !== due || due < today()) {
      throw new BadRequestException('Due date must be today or later');
    }
    const bundleSize = Number(body?.bundleSize);
    if (!Number.isInteger(bundleSize) || bundleSize < 5 || bundleSize > 100) {
      throw new BadRequestException('Pieces per bundle must be 5 to 100');
    }

    const sizes = (body?.sizes ?? {}) as Record<string, unknown>;
    const bundles: { size: string; quantity: number }[] = [];
    for (const size of SIZES) {
      let left = Number(sizes[size] ?? 0);
      if (!Number.isInteger(left) || left < 0 || left > 2000) {
        throw new BadRequestException(`Size ${size} must be 0 to 2000 pieces`);
      }
      for (; left > 0; left -= bundleSize) bundles.push({ size, quantity: Math.min(left, bundleSize) });
    }
    if (!bundles.length || bundles.length > 200) {
      throw new BadRequestException('An order needs 1 to 200 bundles');
    }

    const codes = await this.db.order.findMany({ select: { code: true } });
    const next = Math.max(2000, ...codes.map((o) => Number(o.code.replace('SO-', '')) || 0)) + 1;
    const code = `SO-${next}`;
    try {
      // One nested write: the order and its bundles are saved together.
      await this.db.order.create({
        data: {
          id, code, buyer, style, dueDate,
          quantity: bundles.reduce((n, b) => n + b.quantity, 0),
          bundles: {
            create: bundles.map((b, i) => ({
              ...b, colour, qrCode: `${code}-B${String(i + 1).padStart(2, '0')}`,
            })),
          },
        },
      });
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      throw new ConflictException('Another order was saved at the same moment. Try again.');
    }
    this.gateway.changed();
    return { code, bundles: bundles.length };
  }

  @Post(':id/complete')
  @HttpCode(204)
  @Roles('OWNER')
  async complete(@Param('id', ParseUUIDPipe) id: string) {
    const order = (await this.list()).find((o) => o.id === id);
    if (!order?.allPacked) throw new ConflictException('Not every bundle is packed yet');
    await this.close(id, 'COMPLETED');
  }

  @Post(':id/cancel')
  @HttpCode(204)
  @Roles('OWNER')
  async cancel(@Param('id', ParseUUIDPipe) id: string) {
    await this.close(id, 'CANCELLED');
  }

  // Orders are never deleted, so their scan history stays.
  private async close(id: string, status: 'COMPLETED' | 'CANCELLED') {
    const { count } = await this.db.order.updateMany({ where: { id, status: 'OPEN' }, data: { status } });
    if (!count) throw new ConflictException('This order is already closed');
    this.gateway.changed();
  }
}
