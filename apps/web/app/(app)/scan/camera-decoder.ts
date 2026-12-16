import type { Messages } from '@/lib/i18n/messages';
import type { CameraErrorReason } from '@/lib/qr/camera';

/** Error reason keys emitted by the QR camera scanner UI. */
export type ScannerErrorKey =
  | CameraErrorReason
  | 'unsupported'
  | 'insecure'
  | 'invalid_qr';

export interface NativeBarcodeDetector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

export type JsQrDecoder = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: 'dontInvert' },
) => { data: string } | null;

/** Maps a scanner error key to the localized QR error message. */
export function getScannerErrorMessage(
  key: ScannerErrorKey,
  t: Messages['qr'],
): string {
  const map: Record<ScannerErrorKey, string> = {
    denied: t.cameraDenied,
    security: t.cameraSecurity,
    not_found: t.cameraNotFound,
    in_use: t.cameraInUse,
    constraint: t.cameraConstraint,
    aborted: t.cameraAborted,
    unsupported: t.cameraUnsupported,
    insecure: t.cameraInsecure,
    invalid_qr: t.invalidQr,
    unknown: t.cameraError,
  };
  return map[key] ?? t.cameraError;
}

/** Loads either native `BarcodeDetector` (for QR) or the `jsqr` fallback decoder. */
export async function loadQrDecoder(): Promise<{
  detector: NativeBarcodeDetector | null;
  decoder: JsQrDecoder | null;
}> {
  const ctor = (
    window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
  ).BarcodeDetector;

  if (ctor) {
    try {
      if (ctor.getSupportedFormats) {
        const formats = await ctor.getSupportedFormats();
        if (!formats.includes('qr_code')) {
          throw new Error('qr_code format unsupported');
        }
      }
      return {
        detector: new ctor({ formats: ['qr_code'] }),
        decoder: null,
      };
    } catch {
      // Fall through to jsQR.
    }
  }

  try {
    const loaded = (await import('jsqr')) as unknown as {
      default?: JsQrDecoder;
    };
    const decoder = loaded.default ?? (loaded as unknown as JsQrDecoder);
    return {
      detector: null,
      decoder: typeof decoder === 'function' ? decoder : null,
    };
  } catch {
    return { detector: null, decoder: null };
  }
}

/** Attempts to decode one QR code from the active video frame. */
export async function decodeVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement | null,
  detector: NativeBarcodeDetector | null,
  decoder: JsQrDecoder | null,
): Promise<string | null> {
  if (detector) {
    const codes = await detector.detect(video);
    return codes.find((code) => Boolean(code.rawValue))?.rawValue ?? null;
  }
  if (!decoder || !canvas) return null;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;

  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = decoder(image.data, image.width, image.height, {
    inversionAttempts: 'dontInvert',
  });
  return decoded?.data ?? null;
}
