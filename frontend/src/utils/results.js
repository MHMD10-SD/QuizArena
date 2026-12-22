/** Share of the maximum score, from 0 to 1 (a negative score, after penalties, counts as 0). */
export function ratioOf(result) {
  return result.max_score > 0 ? Math.max(0, result.score) / result.max_score : 0;
}

export const isFinished = (attempt) => attempt.status !== 'in_progress' && attempt.score !== null;

/** Key figures of a student's attempts (most recent first, as the API sends them). */
export function studentFigures(attempts) {
  const finished = attempts.filter(isFinished);
  const ratios = finished.map(ratioOf);
  const best = new Map(); // quiz id -> best score, what the leaderboards count
  for (const { quiz_id: quiz, score } of finished)
    best.set(quiz, Math.max(score, best.get(quiz) ?? -Infinity));
  return {
    finished,
    quizzes: best.size,
    average: ratios.length ? ratios.reduce((sum, r) => sum + r, 0) / ratios.length : null,
    best: ratios.length ? Math.max(...ratios) : null,
    points: [...best.values()].reduce((sum, score) => sum + score, 0),
  };
}

/** The quizzes whose title, description or author contains every word of the search. */
export function searchQuizzes(quizzes, search) {
  const simplify = (text) =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  const words = simplify(search ?? '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return quizzes;
  return quizzes.filter((quiz) => {
    const text = simplify(`${quiz.title} ${quiz.description} ${quiz.owner_name}`);
    return words.every((word) => text.includes(word));
  });
}

/** What the student can do with a quiz. `running`: id of their attempt in progress. */
export function quizState(quiz, running) {
  if (running) return 'running';
  return quiz.attempts_used < quiz.max_attempts ? 'open' : 'done';
}

const ORDER = { running: 0, open: 1, done: 2 };

/** What can be done now comes first: running quiz, then open ones, then finished ones. */
export function sortQuizzes(quizzes, runningByQuiz) {
  const rank = (quiz) => ORDER[quizState(quiz, runningByQuiz.get(quiz.id))];
  return [...quizzes].sort((a, b) => rank(a) - rank(b));
}

export function runningAttempts(attempts) {
  return new Map(
    attempts.filter((a) => a.status === 'in_progress').map((a) => [a.quiz_id, a.attempt_id]),
  );
}

/** Teacher's overview (API) as a Map of quiz id -> { participants, average }. */
export const figuresById = (overview) =>
  overview ? new Map(overview.quizzes.map((quiz) => [quiz.quiz_id, quiz])) : undefined;
