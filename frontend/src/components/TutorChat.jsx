import { useState } from 'react';
import { chatApi } from '../api/endpoints';
import { useApiData } from '../hooks/useApiData';
import { useI18n } from '../hooks/useI18n';
import { ChatBubble, ChatComposer, ChatList } from './chat';
import { Alert, ErrorAlert, Spinner } from './ui';

const SUGGESTIONS = ['tutor.suggestWrong', 'tutor.suggestHardest', 'tutor.suggestPlan'];

/** Students discuss a finished attempt with the AI tutor (Claude, through our backend). */
export function TutorChat({ attemptId }) {
  const { t, lang } = useI18n();
  const {
    data: thread,
    error,
    loading,
    reload,
    setData,
  } = useApiData(() => chatApi.get(attemptId), [attemptId]);
  const [pending, setPending] = useState(null); // message being sent, shown right away
  const [sendError, setSendError] = useState(null);

  async function send(message) {
    if (pending) return false;
    setPending(message);
    setSendError(null);
    try {
      setData(await chatApi.send(attemptId, message, lang));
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
      <section className="flex items-center gap-3 rounded-3xl border border-ink-200 bg-white p-6 text-ink-500">
        <Spinner className="h-5 w-5 text-brand-600" /> {t('common.loading')}
      </section>
    );
  }
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const exhausted = thread.remaining_messages <= 0;

  return (
    <section
      aria-labelledby="tutor-title"
      className="overflow-hidden rounded-3xl border border-ink-200 bg-white"
    >
      <header className="flex items-center gap-3 bg-ink-900 px-5 py-4 text-white">
        <span
          aria-hidden="true"
          className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-brand-600"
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
        <div className="min-w-0">
          <h2 id="tutor-title" className="text-[17px] font-bold">
            {t('tutor.title')}
          </h2>
          <p className="text-xs text-ink-300">
            {t('tutor.subtitle')}
            {thread.enabled &&
              ` · ${t('tutor.remaining', {
                count: thread.remaining_messages,
                max: thread.max_messages,
              })}`}
          </p>
        </div>
      </header>

      {!thread.enabled && (
        <div className="p-5">
          <Alert variant="info">{t('tutor.notConfigured')}</Alert>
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
                <p className="text-sm text-ink-600">{t('tutor.empty')}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => send(t(key))}
                      className="min-h-9 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-[13px] font-semibold text-brand-700 transition hover:bg-brand-100"
                    >
                      {t(key)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {thread.messages.map((message) => (
              <ChatBubble key={message.id} mine={message.role === 'user'} text={message.content} />
            ))}
            {pending && (
              <>
                <ChatBubble mine text={pending} />
                <div className="flex items-center gap-2 text-sm text-ink-500" role="status">
                  <Spinner className="h-4 w-4 text-brand-600" /> {t('tutor.thinking')}
                </div>
              </>
            )}
          </ChatList>

          <div className="border-t border-ink-200 p-4">
            {sendError && (
              <div className="mb-3">
                <ErrorAlert error={sendError} title={t('tutor.sendFailed')} />
              </div>
            )}
            {exhausted ? (
              <p className="text-sm text-ink-500">{t('tutor.exhausted')}</p>
            ) : (
              <ChatComposer
                id="tutor-input"
                placeholder={t('tutor.placeholder')}
                sendLabel={t('tutor.send')}
                onSend={send}
              />
            )}
            <p className="mt-2 text-xs text-ink-500">{t('tutor.disclaimer')}</p>
          </div>
        </>
      )}
    </section>
  );
}
