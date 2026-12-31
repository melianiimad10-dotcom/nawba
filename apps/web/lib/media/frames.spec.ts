import { FrameMonitor } from './frames';

const sample = (frames: number, at: number) => ({ frames, at, width: 1280, height: 720 });

describe('FrameMonitor', () => {
  it('measures the rate over the last seconds only', () => {
    const monitor = new FrameMonitor();
    expect(monitor.push(sample(10, 1000))).toBeNull();
    expect(monitor.push(sample(35, 2000))).toBe(25);
    for (let second = 3; second <= 8; second += 1) {
      monitor.push(sample(35 + (second - 2) * 10, second * 1000));
    }
    expect(monitor.push(sample(105, 9000))).toBe(10);
  });

  it('dates the last picture by its count, not by the open connection', () => {
    const monitor = new FrameMonitor();
    monitor.push(sample(0, 1000));
    expect(monitor.lastFrameAt).toBeNull();
    monitor.push(sample(20, 2000));
    monitor.push(sample(20, 3000));
    monitor.push(sample(20, 9000));
    expect(monitor.lastFrameAt).toBe(2000);
  });

  it('needs a new frame after a pause to call the picture recent', () => {
    const monitor = new FrameMonitor();
    monitor.push(sample(20, 2000));
    monitor.pause();
    monitor.push(sample(20, 60_000));
    expect(monitor.lastFrameAt).toBeNull();
    monitor.push(sample(21, 61_000));
    expect(monitor.lastFrameAt).toBe(61_000);
  });
});
