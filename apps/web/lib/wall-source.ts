import type { RollCallDto } from '@nawba/shared';
import { apiFetch } from './api';
import { toWallSnapshot, type WallSnapshot } from './wall';

/** Read today's roll call with the caller's own rights, reduced for a public screen. */
export async function loadWall(token: string | undefined): Promise<WallSnapshot> {
  return toWallSnapshot(await apiFetch<RollCallDto>('/api/roll-call', {}, token));
}
