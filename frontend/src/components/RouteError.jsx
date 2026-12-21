import { useRouteError } from 'react-router';

/** Hand rendering errors to our ErrorBoundary instead of the router's default error page. */
export function RouteError() {
  throw useRouteError();
}
