/** A single restartable carousel timer. Starting after manual navigation resets
 * the full dwell time; a hidden or paused carousel cannot advance. */
export function createHeroAutoplay(canAdvance: () => boolean, advance: () => void, interval = 6500) {
  let timer: ReturnType<typeof setInterval> | undefined;

  function stop() {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  }

  function start() {
    stop();
    if (!canAdvance()) return;
    timer = setInterval(() => {
      if (canAdvance()) advance();
    }, interval);
  }

  return { start, stop };
}
