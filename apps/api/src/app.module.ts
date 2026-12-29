import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { requireEnv } from './db.js';
import { HealthController } from './health.controller.js';
import { PrismaModule } from './prisma.service.js';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: requireEnv('JWT_SECRET'), signOptions: { expiresIn: '12h' } }),
  ],
  controllers: [HealthController, AuthController],
  providers: [AuthGuard],
})
export class AppModule {}
