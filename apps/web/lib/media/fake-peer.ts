import type { FrameSample } from './frames';
import type { MediaTarget, MediaTools } from './negotiate';

/** Test double of the browser's peer connection, driven by the test. */
export class FakePeer extends EventTarget {
  iceGatheringState = 'complete';
  connectionState = 'new';
  localDescription: { type: string; sdp: string } | null = null;
  remote: string | null = null;
  closed = false;
  transceivers: { media: unknown; init: RTCRtpTransceiverInit }[] = [];
  counters: Partial<FrameSample> & { type?: string } = {};
  readonly replaceTrack = jest.fn().mockResolvedValue(undefined);

  addTransceiver(media: unknown, init: RTCRtpTransceiverInit) {
    this.transceivers.push({ media, init });
    return { sender: { replaceTrack: this.replaceTrack } };
  }

  async createOffer() {
    const kinds = this.transceivers.map(({ media }) =>
      typeof media === 'string' ? media : (media as MediaStreamTrack).kind,
    );
    return { type: 'offer', sdp: kinds.map((kind) => `m=${kind} 9`).join('\n') };
  }

  async setLocalDescription(description: { type: string; sdp: string }) {
    this.localDescription = description;
  }

  async setRemoteDescription({ sdp }: { sdp: string }) {
    this.remote = sdp;
  }

  async getStats() {
    return new Map([['video', { kind: 'video', ...this.counters }]]);
  }

  close() {
    this.closed = true;
  }

  become(state: string) {
    this.connectionState = state;
    this.dispatchEvent(new Event('connectionstatechange'));
  }

  receive(track: { kind: string; stop: () => void }, streams: unknown[]) {
    this.dispatchEvent(Object.assign(new Event('track'), { track, streams }));
  }
}

/** A peer, a recorded HTTP exchange, and the tools that connect them. */
export function fakeMedia(status = 201, location: string | null = '/cam/whep/abc') {
  const peer = new FakePeer();
  const request = jest.fn(async (_url: string, init: RequestInit) =>
    init.method === 'DELETE'
      ? new Response(null, { status: 200 })
      : new Response('answer', {
          status,
          headers: location ? { Location: location } : {},
        }),
  );
  const abort = new AbortController();
  const target: MediaTarget = {
    url: '/media/cam/whep',
    token: 'issued-for-this-test',
    signal: abort.signal,
  };
  const tools = { createPeer: () => peer, request } as unknown as MediaTools;
  return { peer, request, target, tools, abort };
}
