import { useRef, useState } from 'react';
import { importApi } from '../../api/endpoints';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { describeRejection } from '../../i18n/translate';
import { formatDate } from '../../utils/format';
import { inputClass } from '../../utils/styles';
import { Alert, Badge, Button, Card, ErrorAlert, Field } from '../ui';

const MAX_FILE_BYTES = 1_000_000;
const SOURCE_NAMES = { csv: 'CSV', json: 'JSON', opentdb: 'Open Trivia DB' };
const DIFFICULTIES = ['easy', 'medium', 'hard'];

function ImportReport({ report }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <Alert
        variant={report.imported_count > 0 ? 'success' : 'warning'}
        title={t('import.reportTitle', {
          imported: report.imported_count,
          rejected: report.rejected_count,
        })}
      >
        {report.filename
          ? t('import.reportBodyFile', { total: report.total_rows, file: report.filename })
          : t('import.reportBody', { total: report.total_rows })}
      </Alert>
      {report.rejected_rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-ink-200">
          <table className="min-w-full divide-y divide-ink-200 text-sm">
            <thead className="bg-ink-50 text-left text-xs font-semibold uppercase text-ink-500">
              <tr>
                <th className="px-3 py-2">{t('import.colLine')}</th>
                <th className="px-3 py-2">{t('import.colReason')}</th>
                <th className="px-3 py-2">{t('import.colContent')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100 bg-white">
              {report.rejected_rows.map((row, index) => (
                <tr key={`${row.line}-${index}`}>
                  <td className="px-3 py-2 font-mono text-ink-700">{row.line}</td>
                  <td className="px-3 py-2 text-red-700">{describeRejection(row, t)}</td>
                  <td className="max-w-xs truncate px-3 py-2 font-mono text-xs text-ink-500">
                    {row.content}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ImportPanel({ quiz, onImported }) {
  const { t } = useI18n();
  const fileInput = useRef(null);
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState(null); // translation key
  const [uploading, setUploading] = useState(false);
  const [tdb, setTdb] = useState({ amount: '10', category: '18', difficulty: '' });
  const [tdbError, setTdbError] = useState(null); // translation key
  const [fetching, setFetching] = useState(false);
  const [lastReport, setLastReport] = useState(null);
  const [actionError, setActionError] = useState(null);

  const categories = useApiData(() => importApi.categories(), []);
  const history = useApiData(() => importApi.reports(quiz.id), [quiz.id]);

  async function finish(report) {
    setLastReport(report);
    await Promise.all([history.reload(), onImported()]);
  }

  function categoryName(category) {
    const key = `opentdbCategories.${category.id}`;
    return t.has(key) ? t(key) : category.name;
  }

  function chooseFile(event) {
    const selected = event.target.files?.[0] ?? null;
    setFileError(null);
    setFile(null);
    if (!selected) return;
    const extension = selected.name.split('.').pop().toLowerCase();
    if (!['csv', 'json'].includes(extension)) {
      setFileError('validation.fileType');
    } else if (selected.size > MAX_FILE_BYTES) {
      setFileError('validation.fileSize');
    } else {
      setFile(selected);
    }
  }

  async function uploadFile(event) {
    event.preventDefault();
    if (!file) {
      setFileError('validation.fileRequired');
      return;
    }
    setUploading(true);
    setActionError(null);
    try {
      await finish(await importApi.uploadFile(quiz.id, file));
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
    } catch (error) {
      setActionError(error);
    } finally {
      setUploading(false);
    }
  }

  async function importFromTdb(event) {
    event.preventDefault();
    const amount = Number(tdb.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
      setTdbError('validation.amount');
      return;
    }
    setTdbError(null);
    setFetching(true);
    setActionError(null);
    try {
      await finish(
        await importApi.fromOpenTDB(quiz.id, {
          amount,
          category: tdb.category ? Number(tdb.category) : null,
          difficulty: tdb.difficulty || null,
        }),
      );
    } catch (error) {
      setActionError(error);
    } finally {
      setFetching(false);
    }
  }

  return (
    <div className="space-y-6">
      <ErrorAlert error={actionError} title={t('import.failed')} />
      {lastReport && <ImportReport report={lastReport} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="font-bold text-ink-900">{t('import.fileTitle')}</h3>
          <p className="mt-1 text-sm text-ink-500">{t('import.fileIntro')}</p>
          <p className="mt-2 text-sm">
            {t('import.templates')}{' '}
            <a
              href="/exemples/modele_questions.csv"
              download
              className="font-semibold text-brand-600 hover:underline"
            >
              CSV
            </a>{' '}
            ·{' '}
            <a
              href="/exemples/modele_questions.json"
              download
              className="font-semibold text-brand-600 hover:underline"
            >
              JSON
            </a>
          </p>
          <details className="mt-2 text-xs text-ink-500">
            <summary className="cursor-pointer font-medium">{t('import.formatSummary')}</summary>
            <p className="mt-1">{t('import.formatCsv')}</p>
            <p className="mt-1">{t('import.formatJson')}</p>
          </details>
          <form onSubmit={uploadFile} className="mt-4 space-y-3">
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.json"
              onChange={chooseFile}
              className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
            />
            {fileError && <p className="text-xs font-medium text-red-600">{t(fileError)}</p>}
            <Button type="submit" loading={uploading} disabled={!file}>
              {t('import.uploadButton')}
            </Button>
          </form>
        </Card>

        <Card>
          <h3 className="font-bold text-ink-900">{t('import.tdbTitle')}</h3>
          <p className="mt-1 text-sm text-ink-500">{t('import.tdbIntro')}</p>
          <form onSubmit={importFromTdb} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field
                label={t('import.amount')}
                htmlFor="tdb-amount"
                error={tdbError && t(tdbError)}
              >
                <input
                  id="tdb-amount"
                  type="number"
                  min="1"
                  max="50"
                  className={inputClass}
                  value={tdb.amount}
                  onChange={(e) => setTdb({ ...tdb, amount: e.target.value })}
                />
              </Field>
              <Field label={t('import.category')} htmlFor="tdb-category">
                <select
                  id="tdb-category"
                  className={inputClass}
                  value={tdb.category}
                  onChange={(e) => setTdb({ ...tdb, category: e.target.value })}
                >
                  <option value="">{t('common.all')}</option>
                  {(categories.data ?? []).map((category) => (
                    <option key={category.id} value={category.id}>
                      {categoryName(category)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('import.difficulty')} htmlFor="tdb-difficulty">
                <select
                  id="tdb-difficulty"
                  className={inputClass}
                  value={tdb.difficulty}
                  onChange={(e) => setTdb({ ...tdb, difficulty: e.target.value })}
                >
                  <option value="">{t('common.all')}</option>
                  {DIFFICULTIES.map((difficulty) => (
                    <option key={difficulty} value={difficulty}>
                      {t(`difficulty.${difficulty}`)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {categories.error && (
              <p className="text-xs text-amber-700">
                {t('import.categoriesError', { message: categories.error.message })}
              </p>
            )}
            <Button type="submit" loading={fetching}>
              {t('import.tdbButton')}
            </Button>
          </form>
        </Card>
      </div>

      <div>
        <h3 className="mb-2 font-bold text-ink-900">{t('import.historyTitle')}</h3>
        {history.error && <ErrorAlert error={history.error} onRetry={history.reload} />}
        {history.data && history.data.length === 0 && (
          <p className="text-sm text-ink-500">{t('import.historyEmpty')}</p>
        )}
        {history.data && history.data.length > 0 && (
          <ul className="space-y-2">
            {history.data.map((report) => (
              <li key={report.id}>
                <details className="rounded-lg border border-ink-200 bg-white px-4 py-3">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                    <Badge color="brand">{SOURCE_NAMES[report.source]}</Badge>
                    <span className="font-medium text-ink-800">
                      {report.filename ?? 'Open Trivia DB'}
                    </span>
                    <span className="text-ink-500">
                      {t('import.historySummary', {
                        imported: report.imported_count,
                        rejected: report.rejected_count,
                        date: formatDate(report.created_at),
                      })}
                    </span>
                  </summary>
                  <div className="mt-3">
                    <ImportReport report={report} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
