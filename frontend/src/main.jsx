import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteError } from './components/RouteError';
import { AuthProvider } from './context/AuthProvider';
import { LanguageProvider } from './i18n/LanguageProvider';
import '@fontsource-variable/inter';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import './index.css';

// A data router (rather than <BrowserRouter>) lets the quiz page ask before it is left.
const router = createBrowserRouter([{ path: '*', element: <App />, errorElement: <RouteError /> }]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <ErrorBoundary>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ErrorBoundary>
    </LanguageProvider>
  </StrictMode>,
);
