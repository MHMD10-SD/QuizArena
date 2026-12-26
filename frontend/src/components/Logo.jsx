import { Link } from 'react-router';
import { Icon } from './Icon';

export function LogoMark({ className = 'h-9 w-9' }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white ${className}`}
    >
      <Icon name="school" className="h-[56%] w-[56%]" />
    </span>
  );
}

export function LogoLink({ to = '/', compact = false }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-lg">
      <LogoMark />
      <span
        className={`text-xl leading-7 font-semibold tracking-tight text-ink-900 ${compact ? 'max-[380px]:sr-only' : ''}`}
      >
        QuizArena
      </span>
    </Link>
  );
}
