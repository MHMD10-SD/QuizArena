import { useState } from 'react';
import { useApiData } from '../hooks/useApiData';
import { useI18n } from '../hooks/useI18n';
import { ChatBubble, ChatComposer, ChatList } from './chat';
import { Alert, ErrorAlert, Spinner } from './ui';

/**
 * Conversation with the AI (Claude, through our backend), about one attempt.
 * `texts`: section of the translations ('tutor' or 'help'), which share the same keys.
 * `load()` and `ask(message)` return the whole conversation.
 */
export function AiChat({ texts, load, ask, suggestions, onClose }) {
  const { t } = useI18n();
  const { data: thread, error, loading, reload, setData } = useApiData(load, []);
  const [pending, setPending] = useState(null); // message being sent, shown right away
  const [sendError, setSendError] = useState(null);

  async function send(message) {
    if (pending) return false;
    setPending(message);
    setSendError(null);
    try {
      setData(await ask(message));
      return true;
    } catch (err) {
      setSendError(err);
      return false;
    } finally {
      setPending(null);
    }
  }

  if (loading && !thread) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-ink-200 bg-surface p-6 text-ink-500">
        <Spinner className="h-5 w-5 text-link" /> {t('common.loading')}
      </section>
    );
  }
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  return (
    <section
      aria-labelledby={`${texts}-title`}
      className="overflow-hidden rounded-2xl border border-ink-200 bg-surface shadow-xs"
    >
      <header className="flex items-center gap-3 border-b border-ink-200 px-5 py-4">
        <span
          aria-hidden="true"
          className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg bg-brand-100 text-accent"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${texts}-title`} className="leading-6 font-semibold text-ink-900">
            {t(`${texts}.title`)}
          </h2>
          <p className="text-xs text-ink-500">
            {t(`${texts}.subtitle`)}
            {thread.enabled &&
              ` · ${t(`${texts}.remaining`, {
                count: thread.remaining_messages,
                max: thread.max_messages,
              })}`}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-sm font-medium text-ink-600 hover:bg-ink-100"
          >
            {t('common.close')}
          </button>
        )}
      </header>

      {!thread.enabled && (
        <div className="p-5">
          <Alert variant="info">{t(`${texts}.notConfigured`)}</Alert>
        </div>
      )}

      {thread.enabled && (
        <>
          <ChatList
            follow={`${thread.messages.length}-${pending ?? ''}`}
            className="max-h-[28rem] min-h-40"
          >
            {thread.messages.length === 0 && !pending && (
              <div className="py-4 text-center">
                <p className="text-sm text-ink-600">{t(`${texts}.empty`)}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {suggestions.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => send(t(key))}
                      className="min-h-9 rounded-full bg-brand-100 px-3 py-1.5 text-[13px] font-medium text-accent transition-colors hover:bg-brand-200"
                    >
                      {t(key)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <AiMessages messages={thread.messages} />
            {pending && (
              <>
                <ChatBubble mine text={pending} />
                <div className="flex items-center gap-2 text-sm text-ink-500" role="status">
                  <Spinner className="h-4 w-4 text-link" /> {t(`${texts}.thinking`)}
                </div>
              </>
            )}
          </ChatList>

          <div className="border-t border-ink-200 p-4">
            {sendError && (
              <div className="mb-3">
                <ErrorAlert error={sendError} title={t(`${texts}.sendFailed`)} />
              </div>
            )}
            {thread.remaining_messages <= 0 ? (
              <p className="text-sm text-ink-500">{t(`${texts}.exhausted`)}</p>
            ) : (
              <ChatComposer
                id={`${texts}-input`}
                placeholder={t(`${texts}.placeholder`)}
                sendLabel={t(`${texts}.send`)}
                onSend={send}
              />
            )}
            <p className="mt-2 text-xs text-ink-500">{t(`${texts}.disclaimer`)}</p>
          </div>
        </>
      )}
    </section>
  );
}

/** Messages exchanged with the AI, with the question each one is about (during a quiz). */
export function AiMessages({ messages }) {
  const { t } = useI18n();
  return messages.map((message) => {
    const mine = message.role === 'user';
    return (
      <ChatBubble
        key={message.id}
        mine={mine}
        text={message.content}
        label={
          mine && message.question_position
            ? t('result.question', { n: message.question_position })
            : null
        }
      />
    );
  });
}
