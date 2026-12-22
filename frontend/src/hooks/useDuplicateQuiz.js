import { useState } from 'react';
import { useNavigate } from 'react-router';
import { quizApi } from '../api/endpoints';
import { useI18n } from './useI18n';

const MAX_TITLE = 200; // same limit as the API

/** Copy a quiz, then open the copy. `copyingId` is the quiz being copied. */
export function useDuplicateQuiz() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [copyingId, setCopyingId] = useState(null);
  const [error, setError] = useState(null);

  async function duplicate(quiz) {
    setCopyingId(quiz.id);
    setError(null);
    try {
      const suffix = t('editor.copySuffix');
      const title = quiz.title.slice(0, MAX_TITLE - suffix.length - 1);
      const copy = await quizApi.duplicate(quiz.id, `${title} ${suffix}`);
      navigate(`/teacher/quizzes/${copy.id}`, { state: { copiedFrom: quiz.title } });
    } catch (err) {
      setError(err);
      setCopyingId(null);
    }
  }

  return { duplicate, copyingId, error };
}
