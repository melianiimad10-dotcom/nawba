export type CameraSupportReason = 'insecure' | 'unsupported';

export type CameraSupport =
  | { supported: true }
  | { supported: false; reason: CameraSupportReason };

export type CameraErrorReason =
  | 'denied'
  | 'security'
  | 'not_found'
  | 'in_use'
  | 'constraint'
  | 'aborted'
  | 'unknown';

export interface NavigatorMediaDevicesLike {
  mediaDevices?: {
    getUserMedia?: unknown;
  };
}

/**
 * Camera access is only possible in a secure context and with
 * `navigator.mediaDevices.getUserMedia`. This check is pure so the UI can
 * explain why the camera is unavailable without triggering a permission
 * prompt.
 */
export function getCameraSupport(
  navigatorLike: NavigatorMediaDevicesLike | undefined,
  secureContext: boolean,
): CameraSupport {
  if (!secureContext) {
    return { supported: false, reason: 'insecure' };
  }

  const getUserMedia = navigatorLike?.mediaDevices?.getUserMedia;

  if (typeof getUserMedia !== 'function') {
    return { supported: false, reason: 'unsupported' };
  }

  return { supported: true };
}

export function describeCameraError(error: unknown): CameraErrorReason {
  const name =
    error !== null && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'denied';
    case 'SecurityError':
      return 'security';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'not_found';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'in_use';
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return 'constraint';
    case 'AbortError':
      return 'aborted';
    default:
      return 'unknown';
  }
}

export function stopMediaStream(
  stream: MediaStream | null | undefined,
): void {
  if (!stream) {
    return;
  }

  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // A track that already ended is safe to ignore.
    }
  }
}
