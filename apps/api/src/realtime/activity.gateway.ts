import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { OnEvent } from '@nestjs/event-emitter';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ACTIVITY_EVENT, ActivityEvent } from './activity.service';
import { RoleKey } from '../common/enums';

const ADMIN_ROLES: RoleKey[] = ['owner', 'manager', 'support', 'warehouse', 'seller'];

@WebSocketGateway({
  namespace: '/admin',
  cors: { origin: true, credentials: true },
})
export class ActivityGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ActivityGateway.name);
  private readonly recent: ActivityEvent[] = [];

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const cookieHeader = client.handshake.headers.cookie ?? '';
      const cookieToken = cookieHeader
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith('access_token='))
        ?.slice('access_token='.length);
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        (client.handshake.headers.authorization?.startsWith('Bearer ')
          ? client.handshake.headers.authorization.slice(7)
          : undefined) ??
        (cookieToken ? decodeURIComponent(cookieToken) : undefined);

      if (!token) {
        client.disconnect(true);
        return;
      }
      const payload = await this.jwtService.verifyAsync<{ roles?: RoleKey[] }>(token, {
        secret: this.config.get<string>('jwt.accessSecret'),
      });
      const roles = payload.roles ?? [];
      if (!roles.some((role) => ADMIN_ROLES.includes(role))) {
        client.disconnect(true);
        return;
      }
      await client.join('admin');
      client.emit('activity:recent', this.recent.slice(0, 30));
      client.emit('connected', { at: new Date().toISOString() });
    } catch (error) {
      this.logger.debug(`Socket auth failed: ${(error as Error).message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(): void {
    /* no-op */
  }

  @OnEvent(ACTIVITY_EVENT)
  onActivity(event: ActivityEvent): void {
    this.push(event);
  }

  broadcast(event: ActivityEvent): void {
    this.push(event);
  }

  private push(event: ActivityEvent): void {
    this.recent.unshift(event);
    if (this.recent.length > 50) this.recent.pop();
    this.server?.to('admin').emit('activity', event);
  }
}
