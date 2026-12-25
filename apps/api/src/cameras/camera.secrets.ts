import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const MIN_SECRET_LENGTH = 32;
const KEY_LENGTH = 32;
const NONCE_LENGTH = 12;
const TAG_LENGTH = 16;
const URL_VERSION = 'v1';
const TOKEN_CONTEXT = 'nawba-media-token-v1';
export const CAMERA_PATH_PREFIX = 'cam-';

export type MediaAction = 'read' | 'publish';

/** What a token allows. `subject` is the viewing, or the publishing camera. */
export interface MediaGrant {
  action: MediaAction;
  path: string;
  subject: string;
}

interface CameraKeys {
  url: Buffer;
  token: Buffer;
  path: Buffer;
}

function deriveKeys(secret: string): CameraKeys {
  const derive = (purpose: string) =>
    Buffer.from(
      hkdfSync('sha256', secret, '', `nawba-camera-${purpose}-v1`, KEY_LENGTH),
    );
  return { url: derive('url'), token: derive('token'), path: derive('path') };
}

function sameText(left: string, right: string): boolean {
  const [a, b] = [Buffer.from(left), Buffer.from(right)];
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Every use of CAMERA_SECRET_KEY. Without a valid key the API still starts and
 * cameras are simply unavailable: attendance must not depend on them.
 */
@Injectable()
export class CameraSecrets {
  private readonly keys?: CameraKeys;
  private readonly internalSecret?: string;

  constructor(config: ConfigService) {
    const read = (name: string) => {
      const value = config.get<string>(name)?.trim();
      if (value && value.length < MIN_SECRET_LENGTH) {
        new Logger(CameraSecrets.name).error(
          `${name} must be at least ${MIN_SECRET_LENGTH} characters: cameras are unavailable.`,
        );
        return undefined;
      }
      return value || undefined;
    };
    const secret = read('CAMERA_SECRET_KEY');
    this.keys = secret ? deriveKeys(secret) : undefined;
    this.internalSecret = read('MEDIA_INTERNAL_SECRET');
  }

  /** True when both secrets are usable. */
  get ready(): boolean {
    return Boolean(this.keys && this.internalSecret);
  }

  /** Encrypts a camera address. The camera id binds it to its own row. */
  encryptUrl(cameraId: string, url: string): string {
    const nonce = randomBytes(NONCE_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.requireKeys().url, nonce);
    cipher.setAAD(Buffer.from(cameraId));
    const data = Buffer.concat([cipher.update(url, 'utf8'), cipher.final()]);
    const sealed = Buffer.concat([nonce, cipher.getAuthTag(), data]);
    return `${URL_VERSION}.${sealed.toString('base64url')}`;
  }

  /** Reads a camera address back, and fails if the row was altered or moved. */
  decryptUrl(cameraId: string, stored: string): string {
    const { url: key } = this.requireKeys();
    try {
      const [version, body] = stored.split('.');
      if (version !== URL_VERSION) throw new Error('version');
      const sealed = Buffer.from(body, 'base64url');
      const tagEnd = NONCE_LENGTH + TAG_LENGTH;
      const decipher = createDecipheriv(
        'aes-256-gcm',
        key,
        sealed.subarray(0, NONCE_LENGTH),
        { authTagLength: TAG_LENGTH },
      );
      decipher.setAAD(Buffer.from(cameraId));
      decipher.setAuthTag(sealed.subarray(NONCE_LENGTH, tagEnd));
      return Buffer.concat([
        decipher.update(sealed.subarray(tagEnd)),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new ServiceUnavailableException(
        'Camera address cannot be read: enter it again',
      );
    }
  }

  /** Name of the camera on the media server. It cannot be guessed. */
  pathFor(cameraId: string): string {
    const digest = createHmac('sha256', this.requireKeys().path)
      .update(cameraId)
      .digest('hex');
    return `${CAMERA_PATH_PREFIX}${digest.slice(0, 40)}`;
  }

  /**
   * Signs `subject:expiry.signature`. The media server splits a bearer token at
   * the colon and lists the first part next to each connection, which tells us
   * later whose connection it is.
   */
  signToken(grant: MediaGrant, expiresAt: Date): string {
    const expiry = String(Math.floor(expiresAt.getTime() / 1000));
    return `${grant.subject}:${expiry}.${this.tokenMac(grant, expiry)}`;
  }

  /** Checks the part after the colon against what the client is attempting. */
  verifyToken(grant: MediaGrant, proof: string, now = new Date()): boolean {
    const match = /^(\d{1,12})\.([\w-]{43})$/.exec(proof);
    if (!this.keys || !match) return false;
    const [, expiry, signature] = match;
    return (
      sameText(signature, this.tokenMac(grant, expiry)) &&
      Number(expiry) * 1000 > now.getTime()
    );
  }

  /** Header that proves the API's identity to the media server. */
  internalAuthorization(): string {
    if (!this.internalSecret) {
      throw new ServiceUnavailableException('Cameras are not configured');
    }
    const credentials = Buffer.from(`nawba:${this.internalSecret}`);
    return `Basic ${credentials.toString('base64')}`;
  }

  /** Checks the secret shared with the media server. */
  isInternalSecret(value: unknown): boolean {
    return (
      this.internalSecret !== undefined &&
      typeof value === 'string' &&
      sameText(value, this.internalSecret)
    );
  }

  private tokenMac({ action, path, subject }: MediaGrant, expiry: string) {
    return createHmac('sha256', this.requireKeys().token)
      .update([TOKEN_CONTEXT, action, path, subject, expiry].join('\n'))
      .digest('base64url');
  }

  private requireKeys(): CameraKeys {
    if (!this.keys) {
      throw new ServiceUnavailableException('Cameras are not configured');
    }
    return this.keys;
  }
}
