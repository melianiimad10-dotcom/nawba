import { MediaError, mediaFailure } from './errors';

export interface MediaTarget {
  /** Same-origin WHEP or WHIP address. */
  url: string;
  token: string;
  signal: AbortSignal;
}

export interface MediaTools {
  createPeer: () => RTCPeerConnection;
  request: typeof fetch;
}

/** Host candidates arrive at once; a slow interface must not delay the picture. */
const GATHERING_LIMIT_MS = 1500;
/** `disconnected` often heals by itself, `failed` never does. */
const DISCONNECTED_LIMIT_MS = 4000;

export function browserTools(): MediaTools {
  return {
    createPeer: () => new RTCPeerConnection({ bundlePolicy: 'max-bundle' }),
    request: (input, init) => fetch(input, init),
  };
}

/**
 * Address of the created session. A reverse proxy may hide the prefix the
 * server knows, so only the session name is trusted. The token therefore
 * never leaves the address it was issued for.
 */
export function sessionAddress(url: string, location: string | null): string | null {
  const name = location?.split(/[?#]/)[0].split('/').filter(Boolean).pop();
  if (!name || name === 'whep' || name === 'whip') return null;
  return `${url.replace(/\/+$/, '')}/${name}`;
}

function gatheringComplete(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(finish, GATHERING_LIMIT_MS);
    function finish() {
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', check);
      resolve();
    }
    function check() {
      if (peer.iceGatheringState === 'complete') finish();
    }
    peer.addEventListener('icegatheringstatechange', check);
  });
}

/** Release the server side now instead of waiting for its own timeout. */
function deleteSession(address: string | null, target: MediaTarget, tools: MediaTools) {
  if (!address) return;
  void tools
    .request(address, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${target.token}` },
      keepalive: true,
    })
    .catch(() => undefined);
}

/**
 * Exchange one offer and one answer over HTTP, as WHEP and WHIP both do.
 * Returns the function that ends the exchange on both sides.
 */
export async function negotiate(
  peer: RTCPeerConnection,
  target: MediaTarget,
  tools: MediaTools,
): Promise<() => void> {
  let address: string | null = null;
  const close = () => {
    peer.close();
    deleteSession(address, target, tools);
    address = null;
  };
  try {
    await peer.setLocalDescription(await peer.createOffer());
    await gatheringComplete(peer);
    const response = await tools.request(target.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/sdp',
        Authorization: `Bearer ${target.token}`,
      },
      body: peer.localDescription?.sdp ?? '',
      signal: target.signal,
    });
    if (!response.ok) throw new MediaError(mediaFailure(response.status));
    address = sessionAddress(target.url, response.headers.get('location'));
    const sdp = await response.text();
    if (target.signal.aborted) throw new MediaError('unavailable');
    await peer.setRemoteDescription({ type: 'answer', sdp });
    return close;
  } catch (error) {
    close();
    throw error;
  }
}

/** Report a lost connection once, leaving short interruptions a chance to heal. */
export function watchConnection(peer: RTCPeerConnection, onLost: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  peer.addEventListener('connectionstatechange', () => {
    clearTimeout(timer);
    if (peer.connectionState === 'failed') onLost();
    if (peer.connectionState === 'disconnected') {
      timer = setTimeout(() => {
        if (peer.connectionState === 'disconnected') onLost();
      }, DISCONNECTED_LIMIT_MS);
    }
  });
}
