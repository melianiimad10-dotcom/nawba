import { z } from 'zod';
import { uuidSchema } from './common';

/** Rest rooms, prayer rooms and changing rooms are deliberately not offered. */
export const CAMERA_ZONES = [
  'entrance',
  'shop',
  'checkout',
  'warehouse',
  'office',
  'parking',
] as const;
/** `rtsp` is an IP camera; `device` is a phone or computer that films. */
export const CAMERA_SOURCES = ['rtsp', 'device'] as const;
export const CAMERA_PURPOSES = [
  'security',
  'incident',
  'opening_closing',
  'maintenance',
] as const;

export type CameraZone = (typeof CAMERA_ZONES)[number];
export type CameraSource = (typeof CAMERA_SOURCES)[number];
export type CameraPurpose = (typeof CAMERA_PURPOSES)[number];

const rtspUrl = z
  .string()
  .max(500)
  .regex(/^rtsps?:\/\/[^\s]+$/i);

export const createCameraSchema = z
  .object({
    branchId: uuidSchema,
    name: z.string().trim().min(2).max(120),
    zone: z.enum(CAMERA_ZONES),
    source: z.enum(CAMERA_SOURCES),
    /** Required for `rtsp`. Never sent back by the API. */
    url: rtspUrl.optional(),
    /** The manager confirms that people are informed on site. */
    noticePosted: z.boolean(),
    enabled: z.boolean(),
  })
  .strict()
  .refine(({ source, url }) => (source === 'rtsp') === Boolean(url), {
    path: ['url'],
  })
  .refine(({ enabled, noticePosted }) => !enabled || noticePosted, {
    path: ['noticePosted'],
  });
export type CreateCameraInput = z.infer<typeof createCameraSchema>;

export const updateCameraSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    zone: z.enum(CAMERA_ZONES),
    url: rtspUrl,
    noticePosted: z.boolean(),
    enabled: z.boolean(),
  })
  .partial()
  .strict();
export type UpdateCameraInput = z.infer<typeof updateCameraSchema>;

export const watchCameraSchema = z
  .object({ purpose: z.enum(CAMERA_PURPOSES) })
  .strict();
export type WatchCameraInput = z.infer<typeof watchCameraSchema>;

export const cameraAccessQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type CameraAccessQuery = z.infer<typeof cameraAccessQuerySchema>;

/** `unavailable`: the video server did not answer, so nothing is known. */
export type CameraStatus = 'online' | 'offline' | 'disabled' | 'unavailable';

export interface CameraDto {
  id: string;
  branchId: string;
  branchName: string;
  name: string;
  zone: CameraZone;
  source: CameraSource;
  noticePosted: boolean;
  enabled: boolean;
  status: CameraStatus;
  /** People watching at this moment. */
  viewers: number;
}

/** Short-lived permission to connect to the video server. */
export interface CameraStream {
  /** Same-origin WHEP (watch) or WHIP (publish) address. */
  url: string;
  token: string;
  expiresAt: string;
}

export interface CameraWatch extends CameraStream {
  accessId: string;
  /** The page must confirm it is still watching at this interval. */
  keepAliveSeconds: number;
}

/** Register entry for managers. Employees never receive `viewerName`. */
export interface CameraAccessDto {
  id: string;
  cameraName: string;
  zone: CameraZone;
  branchName: string;
  viewerName: string | null;
  viewerRole: string;
  purpose: CameraPurpose;
  startedAt: string;
  endedAt: string | null;
  /** Null while the viewing is in progress. */
  durationSeconds: number | null;
}

export interface CameraAccessPage {
  items: CameraAccessDto[];
  total: number;
  page: number;
  pageSize: number;
}
