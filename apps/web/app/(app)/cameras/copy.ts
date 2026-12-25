import type {
  CameraPurpose,
  CameraSource,
  CameraStatus,
  CameraZone,
} from '@nawba/shared';
import type { CameraErrorReason, CameraSupportReason } from '@/lib/qr/camera';
import type { LinkState } from '@/lib/media/link';
import { ar } from './copy.ar';
import { en } from './copy.en';
import { fr } from './copy.fr';

/** `purpose`: the viewer has not said yet why they watch. */
export type TileState = LinkState | 'purpose';
export type StateText = { word: string; hint: string };

/** Every string of the camera pages; the three languages share this shape. */
export interface CameraCopy {
  zones: Record<CameraZone, string>;
  sources: Record<CameraSource, string>;
  purposes: Record<CameraPurpose, string>;
  statuses: Record<CameraStatus, string>;
  states: Record<TileState, StateText>;
  wall: {
    title: string;
    online: string;
    branch: string;
    allBranches: string;
    layout: string;
    auto: string;
    fullScreen: string;
    exitFullScreen: string;
    previous: string;
    next: string;
    page: string;
    shortcuts: string;
    enlarge: string;
    back: string;
    empty: string;
    emptyBranch: string;
    emptyHint: string;
    emptySlot: string;
    loadError: string;
    stale: string;
    retry: string;
    nextTry: string;
    lastImage: string;
    fps: string;
    manage: string;
    register: string;
    wall: string;
  };
  purpose: {
    ask: string;
    notice: string;
    current: string;
    recorded: string;
    change: string;
  };
  manage: {
    title: string;
    description: string;
    list: string;
    add: string;
    edit: string;
    close: string;
    name: string;
    zone: string;
    zoneHint: string;
    branch: string;
    source: string;
    status: string;
    notice: string;
    noticeYes: string;
    noticeNo: string;
    viewers: string;
    actions: string;
    address: string;
    addressHint: string;
    addressKeep: string;
    addressInvalid: string;
    noticeLabel: string;
    noticeHint: string;
    enabledLabel: string;
    enabledHint: string;
    save: string;
    saving: string;
    saved: string;
    saveError: string;
    empty: string;
    emptyHint: string;
    film: string;
    filmHint: string;
    filmHere: string;
    qrLabel: string;
    copyLink: string;
    copied: string;
    copyFailed: string;
    archive: string;
    archiveTitle: string;
    archiveHint: string;
    archiving: string;
  };
  publish: {
    title: string;
    description: string;
    notDevice: string;
    disabled: string;
    missing: string;
    source: string;
    rear: string;
    front: string;
    allow: string;
    allowing: string;
    start: string;
    stop: string;
    release: string;
    preview: string;
    noPreview: string;
    ready: string;
    states: Record<LinkState, StateText>;
    resolution: string;
    rate: string;
    elapsed: string;
    awake: string;
    awakeOn: string;
    awakeOff: string;
    interrupted: string;
    videoOnly: string;
    errors: Record<CameraSupportReason | CameraErrorReason, string>;
  };
  register: {
    title: string;
    managerHint: string;
    employeeHint: string;
    neverRecorded: string;
    camera: string;
    viewer: string;
    role: string;
    purpose: string;
    started: string;
    duration: string;
    inProgress: string;
    total: string;
    empty: string;
    emptyHint: string;
    loadError: string;
    noBranch: string;
    previous: string;
    next: string;
    page: string;
  };
}

export const cameraCopy = { ar, fr, en };
