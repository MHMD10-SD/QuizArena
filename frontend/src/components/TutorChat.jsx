import { chatApi } from '../api/endpoints';
import { useI18n } from '../hooks/useI18n';
import { AiChat } from './AiChat';

const SUGGESTIONS = ['tutor.suggestWrong', 'tutor.suggestHardest', 'tutor.suggestPlan'];

/** Students discuss a finished attempt with the AI tutor, which knows the correct answers. */
export function TutorChat({ attemptId }) {
  const { lang } = useI18n();
  return (
    <AiChat
      key={attemptId}
      texts="tutor"
      load={() => chatApi.get(attemptId)}
      ask={(message) => chatApi.send(attemptId, message, lang)}
      suggestions={SUGGESTIONS}
    />
  );
}
