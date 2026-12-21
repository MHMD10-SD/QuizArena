import { parseRichText } from '../utils/richText';

/**
 * Question / answer text with its code parts. Only <span> and <code> are used, so it is valid
 * inside headings and buttons, and React escapes the content (no HTML is ever interpreted).
 */
export function RichText({ text, className = '' }) {
  return (
    <span className={`block min-w-0 ${className}`}>
      {parseRichText(text).map((part, index) => {
        if (part.type === 'block') {
          return (
            <code
              key={index}
              className="my-2 block overflow-x-auto rounded-xl bg-ink-900 px-4 py-3 text-left font-mono text-sm leading-relaxed font-normal tracking-normal whitespace-pre text-ink-50"
            >
              {part.value}
            </code>
          );
        }
        if (part.type === 'code') {
          return (
            <code
              key={index}
              className="rounded-md bg-ink-900/8 px-1.5 py-0.5 font-mono text-[0.9em] tracking-normal break-words whitespace-pre-wrap"
            >
              {part.value}
            </code>
          );
        }
        return (
          <span key={index} className="break-words whitespace-pre-wrap">
            {part.value}
          </span>
        );
      })}
    </span>
  );
}
