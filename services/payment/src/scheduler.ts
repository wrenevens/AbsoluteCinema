import type { Scheduler } from './models.js';
export function createScheduler(
  run: () => Promise<unknown>,
  {
    interval = 5000,
    onError = (_error: unknown) => {},
    setTimer = setTimeout,
    clearTimer = clearTimeout,
  }: {
    interval?: number;
    onError?: (error: unknown) => void;
    setTimer?: typeof setTimeout;
    clearTimer?: typeof clearTimeout;
  } = {},
): Scheduler {
  let timer: ReturnType<typeof setTimeout> | undefined,
    active: Promise<void> | undefined,
    stopping = false;
  function schedule() {
    if (!stopping) {
      timer = setTimer(() => void tick(), interval);
      timer.unref?.();
    }
  }
  async function tick(): Promise<void> {
    if (stopping) return;
    if (active) return active;
    if (timer) {
      clearTimer(timer);
      timer = undefined;
    }
    active = Promise.resolve()
      .then(run)
      .then(() => {})
      .catch(onError)
      .finally(() => {
        active = undefined;
        schedule();
      });
    return active;
  }
  return {
    tick,
    start() {
      if (!stopping && !timer && !active) void tick();
    },
    async stop() {
      stopping = true;
      if (timer) clearTimer(timer);
      await active;
    },
  };
}
