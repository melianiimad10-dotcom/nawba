import { readFrames, type FrameSample } from './frames';
import {
  browserTools,
  negotiate,
  watchConnection,
  type MediaTarget,
  type MediaTools,
} from './negotiate';

export interface MediaConnection {
  /** Measured counters of the video, null before media flows. */
  sample: () => Promise<FrameSample | null>;
  close: () => void;
}

export interface ConnectionHandlers {
  onStream?: (stream: MediaStream) => void;
  onLost: () => void;
}

/** Watch a camera (WHEP). Only video is offered, so no sound can be received. */
export async function openWhep(
  target: MediaTarget,
  handlers: ConnectionHandlers,
  tools: MediaTools = browserTools(),
): Promise<MediaConnection> {
  const peer = tools.createPeer();
  peer.addTransceiver('video', { direction: 'recvonly' });
  peer.addEventListener('track', ({ track, streams }) => {
    if (track.kind !== 'video') {
      track.stop();
      return;
    }
    handlers.onStream?.(streams[0] ?? new MediaStream([track]));
  });
  watchConnection(peer, handlers.onLost);
  const close = await negotiate(peer, target, tools);
  return { close, sample: () => readFrames(peer, 'inbound-rtp') };
}
