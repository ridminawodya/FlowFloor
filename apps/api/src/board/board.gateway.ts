import { JwtService } from '@nestjs/jwt';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { COOKIE } from '../auth/auth.guard.js';

@WebSocketGateway()
export class BoardGateway implements OnGatewayConnection {
  @WebSocketServer() private server!: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(socket: Socket) {
    const token = socket.handshake.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);
    try {
      await this.jwt.verifyAsync(token ?? '');
      await socket.join('staff');
    } catch {
      socket.disconnect();
    }
  }

  // Sends no data: each screen reloads the board through the protected API.
  changed() {
    this.server.to('staff').emit('board:changed');
  }
}
