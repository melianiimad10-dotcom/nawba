import type { AuthenticatedUser, CameraDto } from '@nawba/shared';
import { buildNavItems } from '@/lib/navigation';
import { getMessages } from '@/lib/i18n/messages';
import { canManageCameras, canWatchCameras } from '@/lib/roles';
import { apiFailure, confirmationOf } from './camera-api';
import {
  createPayload,
  draftOf,
  hasValidAddress,
  updatePayload,
} from './manage/camera-draft';
import { durationOf, stampOf } from './time';
import { mayRun } from './use-camera-link';

const userWith = (...roles: string[]) => ({ roles }) as AuthenticatedUser;

describe('camera roles', () => {
  it.each([
    ['super_admin', true, true],
    ['company_admin', true, true],
    ['branch_manager', false, true],
    ['hr_manager', false, false],
    ['accountant', false, false],
    ['employee', false, false],
  ])('%s: manages %s, watches %s', (role, manages, watches) => {
    expect(canManageCameras(userWith(role))).toBe(manages);
    expect(canWatchCameras(userWith(role))).toBe(watches);
    const hrefs = buildNavItems(userWith(role), getMessages('fr').nav, 'fr').map(
      ({ href }) => href,
    );
    expect(hrefs.includes('/cameras')).toBe(watches);
    expect(hrefs.includes('/cameras/register')).toBe(!watches);
  });
});

describe('camera answers', () => {
  it('separates a refusal, a closed camera and a server that is down', () => {
    expect([401, 403, 404, 409, 503].map(apiFailure)).toEqual([
      'refused',
      'refused',
      'disabled',
      'disabled',
      'unavailable',
    ]);
    expect([200, 201, 403, 404, 409, 502].map(confirmationOf)).toEqual([
      'ok',
      'ok',
      'refused',
      'ended',
      'ended',
      'failed',
    ]);
  });

  it('starts only online cameras and keeps a running link', () => {
    expect(mayRun('online', 'idle')).toBe(true);
    expect(mayRun('offline', 'idle')).toBe(false);
    expect(mayRun('unavailable', 'live')).toBe(true);
    expect(mayRun('disabled', 'live')).toBe(false);
  });
});

describe('camera form', () => {
  const branchId = '3f0c8a52-6f5e-4d0b-9a53-0d6f1f6d2a11';
  const saved = { source: 'rtsp', name: 'Caisse 1', noticePosted: true } as CameraDto;

  it('sends an address only for an IP camera', () => {
    const phone = { ...draftOf(undefined, branchId), name: 'Entrée' };
    expect(createPayload(phone)).not.toHaveProperty('url');
    const url = ' rtsp://192.0.2.10/stream ';
    expect(createPayload({ ...phone, source: 'rtsp', url })).toMatchObject({
      url: 'rtsp://192.0.2.10/stream',
    });
  });

  it('keeps the hidden address unless a new valid one is typed', () => {
    const draft = draftOf(saved, '');
    expect(draft.url).toBe('');
    expect(hasValidAddress(draft, true)).toBe(true);
    expect(hasValidAddress(draft, false)).toBe(false);
    expect(hasValidAddress({ ...draft, url: 'http://192.0.2.10' }, true)).toBe(false);
    expect(updatePayload(draft)).not.toHaveProperty('url');
  });
});

describe('camera times', () => {
  it('uses the time zone of the organization', () => {
    expect(stampOf(Date.parse('2026-12-22T23:30:05Z'), 'Africa/Algiers')).toBe(
      '2026-12-23 00:30:05',
    );
    expect(durationOf(3849.6)).toBe('01:04:09');
  });
});
