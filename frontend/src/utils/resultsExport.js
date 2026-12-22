import { fileSlug, toCsv } from './csv.js';

const two = (n) => String(n).padStart(2, '0');

/** Local time as "2026-12-21 22:04:09": spreadsheets read it as a real date. */
function localDateTime(value) {
  const d = new Date(value);
  const day = [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-');
  return `${day} ${[d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join(':')}`;
}

function hoursMinutesSeconds(total) {
  return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60].map(two).join(':');
}

/** One line per attempt, grouped by student. `stats` comes from GET /api/quizzes/{id}/stats. */
export function resultsCsv(stats, t) {
  const header = [
    t('stats.colStudent'),
    t('stats.csvRank'),
    t('stats.colStatus'),
    t('stats.colScore'),
    t('stats.csvMax'),
    t('stats.csvPercent'),
    t('stats.csvCorrect'),
    t('stats.csvWrong'),
    t('stats.csvUnanswered'),
    t('stats.colStarted'),
    t('stats.csvTime'),
  ];
  const attempts = [...stats.attempts].sort(
    (a, b) =>
      a.student_name.localeCompare(b.student_name, t.lang) ||
      a.student_id - b.student_id || // two students can have the same name
      a.started_at.localeCompare(b.started_at),
  );
  const rows = attempts.map((a) => {
    const graded = a.score !== null;
    return [
      a.student_name,
      a.rank,
      t(`status.${a.status}`),
      a.score,
      a.max_score,
      graded && a.max_score > 0 ? Math.round((a.score / a.max_score) * 1000) / 10 : null,
      graded ? a.correct_count : null,
      graded ? a.wrong_count : null,
      graded ? a.unanswered_count : null,
      localDateTime(a.started_at),
      a.time_taken_seconds === null ? null : hoursMinutesSeconds(a.time_taken_seconds),
    ];
  });
  return toCsv([header, ...rows], t.lang);
}

export function resultsFilename(stats, t, now = new Date()) {
  const day = localDateTime(now).slice(0, 10);
  return [t('stats.csvFile'), fileSlug(stats.quiz_title), day].filter(Boolean).join('-') + '.csv';
}
