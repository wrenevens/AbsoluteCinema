export function createScheduler(
  run,
  { interval = 5000, onError = () => {}, setTimer = setTimeout, clearTimer = clearTimeout } = {},
) {
  let timer,
    active,
    stopping = false;
  function schedule() {
    if (!stopping) {
      timer = setTimer(() => void tick(), interval);
      timer.unref?.();
    }
  }
  async function tick() {
    if (stopping) return;
    if (active) return active;
    if (timer) {
      clearTimer(timer);
      timer = undefined;
    }
    active = Promise.resolve()
      .then(run)
      .catch((error) => {
        onError(error);
      })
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
