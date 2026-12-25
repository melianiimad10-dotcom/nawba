import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { redactCredentials } from './camera.address';
import { CameraSecrets } from './camera.secrets';

const REQUEST_TIMEOUT_MS = 2_500;
const PAGE_SIZE = 500;
const NOT_FOUND = 404;
/** Sound codecs, as MediaMTX names them. */
const AUDIO_CODECS = new Set([
  'Opus',
  'FLAC',
  'Vorbis',
  'MPEG-4 Audio',
  'MPEG-4 Audio LATM',
  'MPEG-1/2 Audio',
  'AC3',
  'Speex',
  'G726',
  'G722',
  'G711',
  'LPCM',
]);

const sessionSchema = z.object({
  id: z.string(),
  path: z.string(),
  state: z.string(),
  user: z.string().optional(),
});
const pathSchema = z.object({
  name: z.string(),
  ready: z.boolean(),
  tracks: z.array(z.string()).nullish(),
});
const pathConfigSchema = z.object({ name: z.string() });

/** One browser connected to the media server. */
export type MediaSession = z.infer<typeof sessionSchema>;

export interface MediaPath {
  name: string;
  ready: boolean;
  hasAudio: boolean;
}

/** Settings of a path, in the media server's own vocabulary. */
export interface MediaPathConfig {
  source: string;
  sourceOnDemand: boolean;
}

/** Client of the MediaMTX control API (v1.22.1, /v3). */
@Injectable()
export class MediaClient {
  private readonly logger = new Logger(MediaClient.name);
  private readonly baseUrl?: string;

  constructor(
    config: ConfigService,
    private readonly secrets: CameraSecrets,
  ) {
    this.baseUrl = config.get<string>('MEDIA_API_URL')?.trim() || undefined;
  }

  /** False when this installation has no media server. */
  get configured(): boolean {
    return Boolean(this.baseUrl) && this.secrets.ready;
  }

  /** Every browser connection, viewers and publishers. */
  sessions(): Promise<MediaSession[]> {
    return this.list('webrtc/sessions/list', sessionSchema);
  }

  /** State of every path. */
  async paths(): Promise<MediaPath[]> {
    const items = await this.list('paths/list', pathSchema);
    return items.map(({ name, ready, tracks }) => ({
      name,
      ready,
      hasAudio: (tracks ?? []).some((track) => AUDIO_CODECS.has(track)),
    }));
  }

  /** Names of the paths added by the API. */
  async configuredPaths(): Promise<string[]> {
    const items = await this.list('config/paths/list', pathConfigSchema);
    return items.map(({ name }) => name);
  }

  /**
   * Creates the path. An identical path is left alone, and one with another
   * source is restarted, which disconnects its viewers.
   */
  async ensurePath(name: string, config: MediaPathConfig): Promise<void> {
    await this.request('POST', `config/paths/replace/${name}`, config);
  }

  /** Removes a path, which disconnects its viewers and its publisher. */
  async removePath(name: string): Promise<void> {
    await this.request('DELETE', `config/paths/delete/${name}`);
  }

  /** Disconnects one browser. A connection already closed is not an error. */
  async kick(sessionId: string): Promise<void> {
    await this.request('POST', `webrtc/sessions/kick/${sessionId}`);
  }

  private async list<T>(route: string, item: z.ZodType<T>): Promise<T[]> {
    const schema = z.object({ pageCount: z.number(), items: z.array(item) });
    const items: T[] = [];
    for (let page = 0; ; page += 1) {
      const query = `itemsPerPage=${PAGE_SIZE}&page=${page}`;
      const response = await this.request('GET', `${route}?${query}`);
      if (!response) return items;
      const body = schema.parse(await response.json());
      items.push(...body.items);
      if (page + 1 >= body.pageCount) return items;
    }
  }

  /** Returns null for "not found" and hides every other detail of a failure. */
  private async request(
    method: string,
    route: string,
    body?: MediaPathConfig,
  ): Promise<Response | null> {
    if (!this.configured) {
      throw new ServiceUnavailableException('Cameras are not configured');
    }
    try {
      const response = await fetch(new URL(`/v3/${route}`, this.baseUrl), {
        method,
        headers: {
          Authorization: this.secrets.internalAuthorization(),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === NOT_FOUND) return null;
      if (!response.ok) throw new Error(`status ${response.status}`);
      return response;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown';
      this.logger.debug(`${method} failed: ${redactCredentials(reason)}`);
      throw new ServiceUnavailableException('The video server did not answer');
    }
  }
}
