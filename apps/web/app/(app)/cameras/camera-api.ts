import type { CameraPurpose, CameraStream, CameraWatch } from '@nawba/shared';
import { MediaError, type MediaFailure } from '@/lib/media/errors';
import type { Confirmation, LinkSource } from '@/lib/media/link';
import { openWhep } from '@/lib/media/whep';
import { openWhip, type PublishConnection } from '@/lib/media/whip';

/** What an answer of the Nawba API means for a viewer or a filming device. */
export function apiFailure(status: number): MediaFailure {
  if (status === 401 || status === 403) return 'refused';
  // The camera was archived, or disabled since the list was read.
  if (status === 404 || status === 409) return 'disabled';
  return 'unavailable';
}

/** What an answer means for a viewing that must stay in the register. */
export function confirmationOf(status: number): Confirmation {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 401 || status === 403) return 'refused';
  return [404, 409, 410].includes(status) ? 'ended' : 'failed';
}

async function requestGrant<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new MediaError(apiFailure(response.status));
  return (await response.json()) as T;
}

const isVisible = () => document.visibilityState === 'visible';

/** Watch one camera for a stated purpose, with its register entry. */
export function watchSource(cameraId: string, purpose: CameraPurpose): LinkSource {
  return {
    authorize: () =>
      requestGrant<CameraWatch>(`/api/cameras/${cameraId}/watch`, { purpose }),
    connect: openWhep,
    confirm: (accessId) =>
      fetch(`/api/cameras/accesses/${accessId}/keep-alive`, { method: 'POST' }).then(
        ({ status }) => confirmationOf(status),
        () => 'failed',
      ),
    // `keepalive` lets the request finish after the page is closed.
    release: (accessId) =>
      void fetch(`/api/cameras/accesses/${accessId}/end`, {
        method: 'POST',
        keepalive: true,
      }).catch(() => undefined),
    isVisible,
  };
}

/** Send the current lens of this device to one camera. */
export function publishSource(
  cameraId: string,
  currentTrack: () => MediaStreamTrack | null,
  onConnected: (connection: PublishConnection) => void,
): LinkSource {
  return {
    authorize: () => requestGrant<CameraStream>(`/api/cameras/${cameraId}/publish`),
    connect: async (target, handlers) => {
      const track = currentTrack();
      if (!track) throw new MediaError('unavailable');
      const connection = await openWhip(target, track, handlers);
      onConnected(connection);
      return connection;
    },
    isVisible,
  };
}
