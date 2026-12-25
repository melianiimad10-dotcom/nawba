import {
  createCameraSchema,
  type CameraDto,
  type CameraSource,
  type CameraZone,
  type UpdateCameraInput,
} from '@nawba/shared';

export interface CameraDraft {
  branchId: string;
  name: string;
  zone: CameraZone;
  source: CameraSource;
  /** Only what the administrator types now. The saved address is never read. */
  url: string;
  noticePosted: boolean;
  enabled: boolean;
}

/** Start from the saved camera, or from a phone, which needs no equipment. */
export function draftOf(camera: CameraDto | undefined, branchId: string): CameraDraft {
  return {
    branchId: camera?.branchId ?? branchId,
    name: camera?.name ?? '',
    zone: camera?.zone ?? 'entrance',
    source: camera?.source ?? 'device',
    url: '',
    noticePosted: camera?.noticePosted ?? false,
    enabled: camera?.enabled ?? false,
  };
}

/** Same rule as the API, checked here to explain it next to the field. */
export function hasValidAddress(draft: CameraDraft, editing: boolean): boolean {
  if (draft.source !== 'rtsp') return true;
  const url = draft.url.trim();
  if (editing && !url) return true;
  const parsed = createCameraSchema.safeParse({ ...draft, url });
  return parsed.success || !parsed.error.issues.some(({ path }) => path[0] === 'url');
}

export function createPayload(draft: CameraDraft) {
  const { url, ...rest } = draft;
  return draft.source === 'rtsp' ? { ...rest, url: url.trim() } : rest;
}

/** The branch and the source of a camera never change. */
export function updatePayload(draft: CameraDraft): UpdateCameraInput {
  const { name, zone, noticePosted, enabled } = draft;
  const url = draft.url.trim();
  const saved = { name, zone, noticePosted, enabled };
  return draft.source === 'rtsp' && url ? { ...saved, url } : saved;
}
