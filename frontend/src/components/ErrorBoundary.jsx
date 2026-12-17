import { Component } from 'react';
import { LanguageContext } from '../i18n/language-context';

/** Last line of defence: a rendering bug never leaves the user on a blank page. */
export class ErrorBoundary extends Component {
  static contextType = LanguageContext;

  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Unexpected UI error', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const t = this.context?.t ?? ((key) => key);
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink-900">{t('errorBoundary.title')}</h1>
        <p className="mt-2 text-ink-600">{t('errorBoundary.body')}</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            onClick={() => window.location.reload()}
          >
            {t('errorBoundary.reload')}
          </button>
          <a
            href="/"
            className="rounded-lg px-4 py-2 text-sm font-semibold text-ink-700 ring-1 ring-ink-300 hover:bg-ink-50"
          >
            {t('errorBoundary.home')}
          </a>
        </div>
      </div>
    );
  }
}
