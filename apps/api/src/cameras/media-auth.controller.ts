import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  HttpCode,
  Injectable,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CameraSecrets } from './camera.secrets';
import { MediaAuthService } from './media-auth.service';

/** Accepts the media server only, by the secret it shares with the API. */
@Injectable()
export class MediaServerGuard implements CanActivate {
  constructor(private readonly secrets: CameraSecrets) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const [scheme, value] = (request.headers.authorization ?? '').split(' ');
    const credentials = Buffer.from(value ?? '', 'base64').toString('utf8');
    const secret = credentials.slice(credentials.indexOf(':') + 1);
    if (scheme === 'Basic' && this.secrets.isInternalSecret(secret)) {
      return true;
    }
    throw new UnauthorizedException();
  }
}

/** Internal: no public route leads here. */
@Controller('internal/media')
@UseGuards(MediaServerGuard)
export class MediaAuthController {
  constructor(private readonly auth: MediaAuthService) {}

  /**
   * Called by the media server for every connection and every control request.
   * POST /api/internal/media/auth
   */
  @Post('auth')
  @HttpCode(200)
  async authorize(@Body() body: unknown) {
    const answer = await this.auth.authorize(body);
    if (!answer) throw new UnauthorizedException();
    return answer;
  }
}
