import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { BoardController } from './board/board.controller.js';
import { BoardGateway } from './board/board.gateway.js';
import { ScanController } from './board/scan.controller.js';
import { OrdersController } from './board/orders.controller.js';
import { WarningsController } from './board/warnings.controller.js';
import { requireEnv } from './db.js';
import { HealthController } from './health.controller.js';
import { PrismaModule } from './prisma.service.js';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: requireEnv('JWT_SECRET'), signOptions: { expiresIn: '12h' } }),
  ],
  controllers: [HealthController, AuthController, BoardController, ScanController, OrdersController, WarningsController],
  providers: [AuthGuard, BoardGateway],
})
export class AppModule {}
