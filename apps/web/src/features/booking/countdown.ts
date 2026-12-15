import { useEffect, useState } from 'react';

export function useCountdown(deadline: number | null, receivedAt: number) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (deadline === null) return;
    let timeout: number;
    const tick = () => {
      window.clearTimeout(timeout);
      const currentTime = Date.now();
      setNow(currentTime);
      const remaining = deadline - currentTime;
      if (remaining > 0) timeout = window.setTimeout(tick, remaining % 1_000 || 1_000);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline]);

  return deadline === null
    ? null
    : Math.max(0, Math.ceil((deadline - Math.max(now, receivedAt)) / 1_000));
}

export function formatCountdown(seconds: number) {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
