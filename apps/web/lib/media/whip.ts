import { readFrames } from './frames';
import {
  browserTools,
  negotiate,
  watchConnection,
  type MediaTarget,
  type MediaTools,
} from './negotiate';
import type { ConnectionHandlers, MediaConnection } from './whep';

export interface PublishConnection extends MediaConnection {
  /** Swap the front and rear cameras without a new connection. */
  replaceTrack: (track: MediaStreamTrack) => Promise<void>;
}

const MAX_BITRATE = 2_500_000;
/** Formats that every current browser can decode, plus their helpers. */
const COMMON_FORMATS = /\/(h264|vp8|rtx|red|ulpfec)$/i;

function preferCommonFormats(transceiver: RTCRtpTransceiver) {
  if (typeof RTCRtpSender === 'undefined') return;
  const codecs = RTCRtpSender.getCapabilities?.('video')?.codecs.filter(({ mimeType }) =>
    COMMON_FORMATS.test(mimeType),
  );
  if (codecs?.length) transceiver.setCodecPreferences?.(codecs);
}

/** Send one video track (WHIP). A sound track is refused outright. */
export async function openWhip(
  target: MediaTarget,
  track: MediaStreamTrack,
  handlers: Pick<ConnectionHandlers, 'onLost'>,
  tools: MediaTools = browserTools(),
): Promise<PublishConnection> {
  if (track.kind !== 'video') throw new TypeError('Only video can be sent.');
  const peer = tools.createPeer();
  const transceiver = peer.addTransceiver(track, {
    direction: 'sendonly',
    sendEncodings: [{ maxBitrate: MAX_BITRATE }],
  });
  preferCommonFormats(transceiver);
  watchConnection(peer, handlers.onLost);
  const close = await negotiate(peer, target, tools);
  return {
    close,
    sample: () => readFrames(peer, 'outbound-rtp'),
    replaceTrack: (next) => transceiver.sender.replaceTrack(next),
  };
}
