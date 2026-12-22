import { useState } from 'react';
import { chatApi } from '../api/endpoints';
import { useApiData } from '../hooks/useApiData';
import { useI18n } from '../hooks/useI18n';
import { AiChat, AiMessages } from './AiChat';
import { Icon } from './Icon';
import { Button, Card } from './ui';

const SUGGESTIONS = ['help.suggestRephrase', 'help.suggestWord', 'help.suggestScoring'];

/**
 * AI help during a quiz, when the teacher allows it. It explains the wording of the question on
 * screen, never the answer: the rules are enforced by the server (domain/exam_help.py).
 */
export function HelpChat({ attemptId, questionId }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);

  if (!open)
    return (
      <Card className="rounded-2xl p-5 sm:p-6">
        <h2 className="leading-6 font-semibold text-ink-900">{t('help.title')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-500">{t('help.intro')}</p>
        <Button variant="secondary" className="mt-3.5" onClick={() => setOpen(true)}>
          <Icon name="info" />
          {t('help.open')}
        </Button>
      </Card>
    );

  return (
    <AiChat
      texts="help"
      load={() => chatApi.help(attemptId)}
      ask={(message) => chatApi.askHelp(attemptId, questionId, message, lang)}
      suggestions={SUGGESTIONS}
      onClose={() => setOpen(false)}
    />
  );
}

/** For the teacher: what the student asked the AI during the quiz. Nothing when nothing was. */
export function HelpTranscript({ attemptId }) {
  const { t } = useI18n();
  const { data: thread } = useApiData(() => chatApi.help(attemptId), [attemptId]);
  if (!thread?.messages.length) return null;
  return (
    <section
      aria-labelledby="transcript-title"
      className="overflow-hidden rounded-xl border border-ink-200 bg-surface shadow-xs"
    >
      <h2 id="transcript-title" className="px-5 pt-5 leading-6 font-semibold text-ink-900">
        {t('help.transcriptTitle')}
      </h2>
      <p className="mt-1 px-5 pb-4 text-sm text-ink-500">{t('help.transcriptBody')}</p>
      <div className="max-h-96 space-y-3.5 overflow-y-auto border-t border-ink-200 p-5">
        <AiMessages messages={thread.messages} />
      </div>
    </section>
  );
}
