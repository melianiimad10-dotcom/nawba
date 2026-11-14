import {
  describeCameraError,
  getCameraSupport,
  stopMediaStream,
} from './camera';

describe('camera helpers', () => {
  it('refuses camera support outside a secure context', () => {
    expect(
      getCameraSupport(
        { mediaDevices: { getUserMedia: jest.fn() } },
        false,
      ),
    ).toEqual({ supported: false, reason: 'insecure' });
  });

  it('reports unsupported browsers without getUserMedia', () => {
    expect(getCameraSupport(undefined, true)).toEqual({
      supported: false,
      reason: 'unsupported',
    });
    expect(getCameraSupport({ mediaDevices: {} }, true)).toEqual({
      supported: false,
      reason: 'unsupported',
    });
  });

  it('supports a secure context with getUserMedia', () => {
    expect(
      getCameraSupport(
        { mediaDevices: { getUserMedia: jest.fn() } },
        true,
      ),
    ).toEqual({ supported: true });
  });

  it.each([
    ['NotAllowedError', 'denied'],
    ['PermissionDeniedError', 'denied'],
    ['SecurityError', 'security'],
    ['NotFoundError', 'not_found'],
    ['DevicesNotFoundError', 'not_found'],
    ['NotReadableError', 'in_use'],
    ['TrackStartError', 'in_use'],
    ['OverconstrainedError', 'constraint'],
    ['ConstraintNotSatisfiedError', 'constraint'],
    ['AbortError', 'aborted'],
    ['SomethingElse', 'unknown'],
  ])('maps %s to %s', (name, expected) => {
    expect(describeCameraError({ name })).toBe(expected);
  });

  it('maps non-error values to unknown', () => {
    expect(describeCameraError(null)).toBe('unknown');
    expect(describeCameraError('camera failed')).toBe('unknown');
  });

  it('stops every track and tolerates a missing stream', () => {
    const first = jest.fn();
    const second = jest.fn();
    const stream = {
      getTracks: () => [{ stop: first }, { stop: second }],
    } as unknown as MediaStream;

    stopMediaStream(stream);

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(() => stopMediaStream(null)).not.toThrow();
  });
});
