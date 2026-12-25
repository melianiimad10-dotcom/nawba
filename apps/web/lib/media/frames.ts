/** Cumulative counters read from the peer connection at one moment. */
export interface FrameSample {
  frames: number;
  width: number | null;
  height: number | null;
  at: number;
}

/** Window long enough to smooth a one-second timer, short enough to follow. */
const WINDOW_MS = 3000;
const MIN_SPAN_MS = 900;

/**
 * Measures the real frame rate and the age of the last picture from the
 * counters alone: a connection can stay open while the picture stands still.
 */
export class FrameMonitor {
  private samples: FrameSample[] = [];
  /** Null until a frame has arrived. */
  lastFrameAt: number | null = null;

  /** Returns the frame rate, null until two distant samples exist. */
  push(sample: FrameSample): number | null {
    const previous = this.samples[this.samples.length - 1];
    if (previous && sample.frames < previous.frames) this.samples = [];
    if (sample.frames > (previous?.frames ?? 0)) this.lastFrameAt = sample.at;
    this.samples = this.samples.filter(({ at }) => sample.at - at <= WINDOW_MS);
    this.samples.push(sample);
    return this.rate();
  }

  /**
   * A hidden tab stops decoding, so the age of the picture means nothing
   * there. The count is kept: only a new frame proves the picture moves.
   */
  pause() {
    this.lastFrameAt = null;
  }

  private rate(): number | null {
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const span = last.at - first.at;
    if (span < MIN_SPAN_MS) return null;
    return Math.round(((last.frames - first.frames) * 1000) / span);
  }
}

type Direction = 'inbound-rtp' | 'outbound-rtp';

/** Read the video counters of one direction, or null before media flows. */
export async function readFrames(
  peer: RTCPeerConnection,
  direction: Direction,
): Promise<FrameSample | null> {
  const counter = direction === 'inbound-rtp' ? 'framesDecoded' : 'framesSent';
  let sample: FrameSample | null = null;
  (await peer.getStats()).forEach((report) => {
    if (report.type !== direction || report.kind !== 'video') return;
    sample = {
      frames: Number(report[counter] ?? 0),
      width: report.frameWidth ?? null,
      height: report.frameHeight ?? null,
      at: Date.now(),
    };
  });
  return sample;
}
