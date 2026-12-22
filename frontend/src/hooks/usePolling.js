import { useEffect, useRef } from 'react';

/** Call `task` every `delay` ms, only while the tab is visible, and as soon as it is shown again. */
export function usePolling(task, delay, active = true) {
  const latest = useRef(task);
  useEffect(() => {
    latest.current = task;
  });

  useEffect(() => {
    if (!active) return undefined;
    const run = () => {
      if (!document.hidden) latest.current();
    };
    const timer = setInterval(run, delay);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [delay, active]);
}
