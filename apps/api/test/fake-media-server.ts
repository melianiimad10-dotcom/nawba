import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Remembers paths and connections, as the real media server's API does. */
export class FakeMediaServer {
  readonly paths = new Map<string, { source: string }>();
  sessions: { id: string; path: string; state: string; user: string }[] = [];
  private readonly server: Server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const answer = this.handle(req.method!, req.url!.split('?')[0], body);
      res.statusCode = answer ? 200 : 404;
      res.end(JSON.stringify(answer ?? {}));
    });
  });

  async start(): Promise<string> {
    await new Promise<void>((done) => this.server.listen(0, '127.0.0.1', done));
    const { port } = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  stop() {
    this.server.closeAllConnections();
    this.server.close();
  }

  private handle(method: string, url: string, body: string): object | null {
    const name = url.split('/').at(-1)!;
    const names = [...this.paths.keys()];
    if (url === '/v3/webrtc/sessions/list') return this.page(this.sessions);
    if (url === '/v3/config/paths/list') {
      return this.page(names.map((path) => ({ name: path })));
    }
    if (url === '/v3/paths/list') {
      return this.page(names.map((path) => ({ name: path, ready: true })));
    }
    if (url.startsWith('/v3/config/paths/replace/')) {
      this.paths.set(name, JSON.parse(body));
      return {};
    }
    if (method === 'DELETE') {
      this.sessions = this.sessions.filter(({ path }) => path !== name);
      return this.paths.delete(name) ? {} : null;
    }
    const before = this.sessions.length;
    this.sessions = this.sessions.filter(({ id }) => id !== name);
    return this.sessions.length < before ? {} : null;
  }

  private page(items: object[]) {
    return { itemCount: items.length, pageCount: 1, items };
  }
}
