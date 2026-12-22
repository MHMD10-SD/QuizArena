import { useEffect, useRef, useState } from 'react';
import { inputClass } from '../utils/styles';
import { Icon } from './Icon';
import { RichText } from './RichText';
import { Button } from './ui';

const MAX_LENGTH = 2000;

export function ChatBubble({ mine, text, label, footer }) {
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {label && <p className="mb-1 px-1 text-xs font-medium text-ink-500">{label}</p>}
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words whitespace-pre-line ${
          mine ? 'rounded-br-sm bg-brand-600 text-white' : 'rounded-bl-sm bg-ink-100 text-ink-900'
        }`}
      >
        {/* Code sent by a person or by the assistant is readable on both colours. */}
        <RichText text={text} />
      </div>
      {footer && <p className="mt-1 px-1 text-xs text-ink-500">{footer}</p>}
    </div>
  );
}

/** Scrollable list that follows the conversation: it goes down whenever `follow` changes. */
export function ChatList({ follow, className = '', children }) {
  const ref = useRef(null);
  useEffect(() => {
    const list = ref.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [follow]);
  return (
    <div
      ref={ref}
      aria-live="polite"
      className={`space-y-3.5 overflow-y-auto bg-surface px-5 py-5 ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Text box and send button. `onSend(text)` returns a promise of true once the message is sent;
 * otherwise the text is given back, so nothing is lost.
 */
export function ChatComposer({ id, placeholder, sendLabel, onSend }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setDraft('');
    const sent = await onSend(text);
    if (!sent) setDraft(text);
    setBusy(false);
  }

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <label htmlFor={id} className="sr-only">
        {placeholder}
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={MAX_LENGTH}
        value={draft}
        // Not `disabled`: it would lose the focus, and during a quiz the letters typed next
        // would pick an answer (keyboard shortcuts A-F).
        readOnly={busy}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send();
          }
        }}
        placeholder={placeholder}
        className={`${inputClass} resize-y`}
      />
      <Button type="submit" loading={busy} disabled={!draft.trim()}>
        {sendLabel}
        <Icon name="send" className="h-[18px] w-[18px]" />
      </Button>
    </form>
  );
}
