import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHeroAutoplay } from '../src/utils/heroAutoplay';

describe('hero autoplay', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('advances every 6.5 seconds, including after wrapping', () => {
    let slide = 0;
    const autoplay = createHeroAutoplay(() => true, () => { slide = (slide + 1) % 3; });
    autoplay.start();
    vi.advanceTimersByTime(6499);
    expect(slide).toBe(0);
    vi.advanceTimersByTime(1);
    expect(slide).toBe(1);
    vi.advanceTimersByTime(6500);
    expect(slide).toBe(2);
    vi.advanceTimersByTime(6500);
    expect(slide).toBe(0);
    autoplay.stop();
  });

  it('resets the dwell after a manual selection without duplicate intervals', () => {
    const advance = vi.fn();
    const autoplay = createHeroAutoplay(() => true, advance);
    autoplay.start();
    vi.advanceTimersByTime(5000);
    autoplay.start();
    vi.advanceTimersByTime(6499);
    expect(advance).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(advance).toHaveBeenCalledTimes(1);
    autoplay.stop();
  });

  it('supports pause and resume, and suppresses background-tab advances', () => {
    let enabled = true;
    const advance = vi.fn();
    const autoplay = createHeroAutoplay(() => enabled, advance);
    autoplay.start();
    enabled = false;
    vi.advanceTimersByTime(13000);
    expect(advance).not.toHaveBeenCalled();
    autoplay.start();
    enabled = true;
    autoplay.start();
    vi.advanceTimersByTime(6500);
    expect(advance).toHaveBeenCalledTimes(1);
    autoplay.stop();
    vi.advanceTimersByTime(6500);
    expect(advance).toHaveBeenCalledTimes(1);
  });
});
