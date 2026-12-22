import { useState } from 'react';
import { chatApi } from '../api/endpoints';
import { useApiData } from '../hooks/useApiData';
import { useI18n } from '../hooks/useI18n';
import { AiChat, AiMessages } from './AiChat';
import { Button } from './ui';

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
      <div className="rounded-[20px] border border-ink-200 bg-white p-5">
        <p className="font-display text-base font-bold">{t('help.title')}</p>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{t('help.intro')}</p>
        <Button variant="secondary" className="mt-3.5" onClick={() => setOpen(true)}>
          {t('help.open')}
        </Button>
      </div>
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
      className="overflow-hidden rounded-[20px] border border-ink-200 bg-white"
    >
      <h2 id="transcript-title" className="px-5 pt-5 text-[17px] font-bold">
        {t('help.transcriptTitle')}
      </h2>
      <p className="mt-1 px-5 pb-4 text-sm text-ink-600">{t('help.transcriptBody')}</p>
      <div className="max-h-96 space-y-3.5 overflow-y-auto border-t border-ink-200 bg-[#FAFBFD] p-5">
        <AiMessages messages={thread.messages} />
      </div>
    </section>
  );
}
