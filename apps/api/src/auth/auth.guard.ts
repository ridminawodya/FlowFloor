import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable,
  SetMetadata, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

export const COOKIE = 'ff_session';
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

export interface SessionUser {
  id: string;
  staffCode: string;
  name: string;
  role: Role;
  stage: { id: number; name: string } | null;
}

export type AuthedRequest = Request & { user: SessionUser };

export const userSelect = {
  id: true, staffCode: true, name: true, role: true,
  stage: { select: { id: true, name: true } },
} as const;

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly db: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = req.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);

    let id: string;
    try {
      id = (await this.jwt.verifyAsync<{ sub: string }>(token ?? '')).sub;
    } catch {
      throw new UnauthorizedException('Please sign in');
    }

    // Read the user each time, so deactivating someone takes effect at once.
    const user = await this.db.user.findFirst({ where: { id, active: true }, select: userSelect });
    if (!user) throw new UnauthorizedException('Please sign in');
    req.user = user;

    const roles = this.reflector.get<Role[] | undefined>('roles', context.getHandler());
    if (roles && !roles.includes(user.role)) {
      throw new ForbiddenException('Your role cannot do this');
    }
    return true;
  }
}
