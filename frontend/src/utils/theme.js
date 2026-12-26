/** Light or dark theme: the colours are in index.css, chosen by <html data-theme>. */
const STORAGE_KEY = 'quizarena.theme';
const listeners = new Set();

function savedTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light'; // storage unavailable
  }
}

let current = savedTheme();

function show() {
  document.documentElement.dataset.theme = current;
}
show(); // as soon as this file is loaded, before the first render

export const theme = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => current,
  toggle() {
    current = current === 'dark' ? 'light' : 'dark';
    show();
    try {
      localStorage.setItem(STORAGE_KEY, current);
    } catch {
      // the choice simply won't survive a reload
    }
    listeners.forEach((listener) => listener());
  },
};
