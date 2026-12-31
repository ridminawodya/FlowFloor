import {
  BadRequestException, Body, ConflictException, Controller, Get, HttpCode,
  NotFoundException, Param, ParseUUIDPipe, Post, Req, UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { AuthGuard, Roles, type AuthedRequest } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma.service.js';
import { BoardGateway } from './board.gateway.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller()
@UseGuards(AuthGuard)
export class ScanController {
  constructor(
    private readonly db: PrismaService,
    private readonly gateway: BoardGateway,
  ) {}

  @Post('scans')
  @HttpCode(200)
  async scan(
    @Body() body: { id?: string; userId?: string; qrCode?: string; stageId?: number; rejectedQty?: number; scannedAt?: string } | undefined,
    @Req() req: AuthedRequest,
  ) {
    const id = String(body?.id ?? '');
    const qrCode = String(body?.qrCode ?? '').trim().toUpperCase();
    const rejectedQty = Number(body?.rejectedQty ?? 0);
    if (!UUID.test(id) || !qrCode) throw new BadRequestException('Scan is incomplete');

    // A phone's queued scan must never be saved under someone else's name.
    if (body?.userId && body.userId !== req.user.id) {
      throw new UnauthorizedException('Sign in as the person who scanned');
    }
    // Keep the phone's time unless its clock is clearly wrong.
    const sent = Date.parse(body?.scannedAt ?? '');
    const age = Date.now() - sent;
    const scannedAt = age > -300_000 && age < 30 * 86_400_000 ? new Date(sent) : new Date();

    // The same scan sent again is answered, never saved twice.
    if (await this.db.scanEvent.findUnique({ where: { id } })) {
      return { message: 'This scan was already received' };
    }

    const [bundle, stages] = await Promise.all([
      this.db.bundle.findUnique({
        where: { qrCode },
        include: {
          order: { select: { status: true } },
          scans: { where: { active: true }, include: { user: { select: { name: true } } } },
        },
      }),
      this.db.stage.findMany({ orderBy: { sequence: 'asc' } }),
    ]);
    if (!bundle) throw new NotFoundException(`No bundle has the code ${qrCode}`);
    if (bundle.order.status !== 'OPEN') {
      throw new ConflictException(`The order for ${qrCode} is closed`);
    }
    if (!Number.isInteger(rejectedQty) || rejectedQty < 0 || rejectedQty > bundle.quantity) {
      throw new BadRequestException(`Rejected pieces must be 0 to ${bundle.quantity}`);
    }

    const done = new Set(bundle.scans.map((s) => s.stageId));
    // Workers record their own stage. Supervisors record the next one waiting.
    const stage =
      req.user.role === 'WORKER'
        ? stages.find((s) => s.id === req.user.stage?.id)
        : stages.find((s) => (body?.stageId ? s.id === body.stageId : !done.has(s.id)));
    if (!stage) throw new ConflictException(`${qrCode} has nothing left to record`);

    const earlier = bundle.scans.find((s) => s.stageId === stage.id);
    if (earlier) {
      throw new ConflictException(`${stage.name} already recorded by ${earlier.user.name}`);
    }

    try {
      await this.db.scanEvent.create({
        data: {
          id, bundleId: bundle.id, stageId: stage.id, userId: req.user.id,
          rejectedQty, scannedAt,
        },
      });
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      throw new ConflictException('That was just recorded. Scan again to check.');
    }
    this.gateway.changed();

    const gaps = stages.filter((s) => s.sequence < stage.sequence && !done.has(s.id));
    const warning = gaps.length ? `. Not yet scanned: ${gaps.map((s) => s.name).join(', ')}` : '';
    return { message: `${qrCode}: ${stage.name} done${warning}` };
  }

  @Get('scans/recent')
  @Roles('OWNER', 'SUPERVISOR')
  async recent() {
    const scans = await this.db.scanEvent.findMany({
      where: { active: true },
      orderBy: { receivedAt: 'desc' },
      take: 8,
      include: {
        bundle: { select: { qrCode: true } },
        stage: { select: { name: true } },
        user: { select: { name: true } },
      },
    });
    return scans.map((s) => ({
      id: s.id, code: s.bundle.qrCode, stage: s.stage.name, by: s.user.name,
    }));
  }

  @Post('scans/:id/undo')
  @HttpCode(204)
  @Roles('OWNER', 'SUPERVISOR')
  async undo(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    // The row is kept, so there is a record of who undid it.
    const { count } = await this.db.scanEvent.updateMany({
      where: { id, active: true },
      data: { active: null, voidedAt: new Date(), voidedById: req.user.id },
    });
    if (!count) throw new ConflictException('That scan was already undone');
    this.gateway.changed();
  }

  @Get('labels')
  @Roles('OWNER', 'SUPERVISOR')
  labels() {
    return this.db.bundle.findMany({
      where: { order: { status: 'OPEN' } },
      orderBy: { qrCode: 'asc' },
      select: {
        qrCode: true, size: true, colour: true, quantity: true,
        order: { select: { buyer: true, style: true } },
      },
    });
  }
}
