import {
  Body, Controller, Get, HttpCode, HttpException, Post, Req, Res,
  UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import { hashPin, verifyPin } from '../db.js';
import { PrismaService } from '../prisma.service.js';
import { AuthGuard, COOKIE, Roles, userSelect, type AuthedRequest } from './auth.guard.js';

const MAX_TRIES = 5;
const LOCK_MS = 5 * 60_000;
const SESSION_MS = 12 * 60 * 60_000; // one long shift
const dummyHash = hashPin('unused');

@Controller()
export class AuthController {
  // Held in memory: resets on restart, which is fine for a single server.
  private readonly tries = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  @Post('auth/login')
  @HttpCode(200)
  async login(
    @Body() body: { staffCode?: unknown; pin?: unknown } | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const code = String(body?.staffCode ?? '').trim().toUpperCase().slice(0, 12);
    const pin = String(body?.pin ?? '').slice(0, 12);

    let entry = this.tries.get(code);
    if (!entry || entry.until < Date.now()) entry = { count: 0, until: Date.now() + LOCK_MS };
    if (entry.count >= MAX_TRIES) {
      throw new HttpException('Too many tries. Wait 5 minutes.', 429);
    }
    // Counted before checking, so parallel guesses cannot slip through.
    entry.count++;
    if (this.tries.size > 1000) this.tries.clear();
    this.tries.set(code, entry);

    const found = await this.db.user.findFirst({
      where: { staffCode: code, active: true },
      select: { ...userSelect, pinHash: true },
    });
    const ok = verifyPin(pin, found?.pinHash ?? dummyHash);
    if (!found || !ok) throw new UnauthorizedException('Staff code or PIN is wrong');

    this.tries.delete(code);
    const { pinHash: _, ...user } = found;
    res.cookie(COOKIE, await this.jwt.signAsync({ sub: user.id }), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_MS,
    });
    return user;
  }

  @Post('auth/logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE);
  }

  @Get('auth/me')
  @UseGuards(AuthGuard)
  me(@Req() req: AuthedRequest) {
    return req.user;
  }

  @Get('staff')
  @UseGuards(AuthGuard)
  @Roles('OWNER', 'SUPERVISOR')
  staff(@Req() req: AuthedRequest) {
    // Supervisors manage the floor, so they see floor workers only.
    return this.db.user.findMany({
      where: { active: true, ...(req.user.role === 'SUPERVISOR' && { role: 'WORKER' as const }) },
      select: userSelect,
      orderBy: { staffCode: 'asc' },
    });
  }
}
