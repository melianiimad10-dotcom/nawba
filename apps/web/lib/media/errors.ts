/**
 * Why a media exchange failed, in terms a screen can explain.
 * `offline`: the server answered that the camera sends nothing.
 * `expired`: the short-lived permission must be renewed.
 */
export type MediaFailure = 'offline' | 'expired' | 'refused' | 'disabled' | 'unavailable';

export class MediaError extends Error {
  constructor(public readonly code: MediaFailure) {
    super(`Media exchange failed: ${code}`);
    this.name = 'MediaError';
  }
}

/** Translate an answer of the video server (WHEP and WHIP endpoints). */
export function mediaFailure(status: number): MediaFailure {
  if (status === 401) return 'expired';
  if (status === 403) return 'refused';
  if (status === 404) return 'offline';
  return 'unavailable';
}

/** Anything that is not a known answer means the server was not reached. */
export function failureOf(error: unknown): MediaFailure {
  return error instanceof MediaError ? error.code : 'unavailable';
}
