import { useSyncExternalStore } from 'react';
import { useI18n } from '../hooks/useI18n';
import { theme } from '../utils/theme';
import { Icon } from './Icon';

export const ICON_BUTTON =
  'relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-ink-200 bg-surface text-ink-900 transition-colors hover:bg-ink-100';

export function ThemeToggle() {
  const { t } = useI18n();
  const dark = useSyncExternalStore(theme.subscribe, theme.getSnapshot) === 'dark';
  const label = t(dark ? 'nav.lightMode' : 'nav.darkMode');
  return (
    <button
      type="button"
      onClick={theme.toggle}
      aria-label={label}
      title={label}
      className={ICON_BUTTON}
    >
      <Icon name={dark ? 'lightMode' : 'darkMode'} />
    </button>
  );
}
