import { useEffect, useState, useSyncExternalStore } from 'react';
import { slowRequests } from '../api/client';
import { healthApi } from '../api/endpoints';
import { useI18n } from '../hooks/useI18n';
import { Spinner } from './ui';

/**
 * The free Render plan puts the API to sleep after 15 min of inactivity (~30-60 s to wake up).
 * We ping /health on load and show a clear message while any request is slow.
 */
export function ColdStartBanner() {
  const { t } = useI18n();
  const slowCount = useSyncExternalStore(slowRequests.subscribe, slowRequests.getSnapshot);
  const [unreachable, setUnreachable] = useState(false);

  // Check on load; while the server is unreachable, check again every 10 s so the banner
  // disappears by itself once it is back.
  useEffect(() => {
    let cancelled = false;
    let timer = null;
    function check() {
      healthApi
        .check()
        .then(() => !cancelled && setUnreachable(false))
        .catch(() => {
          if (cancelled) return;
          setUnreachable(true);
          timer = setTimeout(check, 10000);
        });
    }
    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  if (slowCount > 0) {
    return (
      <div className="bg-amber-100 text-amber-900" role="status" aria-live="polite">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 text-sm">
          <Spinner className="h-4 w-4 shrink-0" />
          <span>
            <strong>{t('banner.waking')}</strong> {t('banner.wakingDetail')}
          </span>
        </div>
      </div>
    );
  }
  if (unreachable) {
    return (
      <div className="bg-red-100 text-red-800" role="alert">
        <div className="mx-auto max-w-6xl px-4 py-2 text-sm">{t('banner.unreachable')}</div>
      </div>
    );
  }
  return null;
}
