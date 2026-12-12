// DEV ONLY: sends browser errors to Django so they show up in backend/logs/errors.log.
// Does nothing in a production build (import.meta.env.DEV is false there).

const ENDPOINT = '/api/dev/frontend-log/';
const MAX_PER_MINUTE = 20;
let sentTimes: number[] = [];

export const reportDevError = (kind: string, message: string, stack?: string) => {
  if (!import.meta.env.DEV) return;

  // Simple cap so an error loop cannot flood the log
  const now = Date.now();
  sentTimes = sentTimes.filter((t) => now - t < 60_000);
  if (sentTimes.length >= MAX_PER_MINUTE) return;
  sentTimes.push(now);

  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, message, stack: stack ?? '', page: window.location.pathname }),
    keepalive: true,
  }).catch(() => undefined); // logging must never break the app
};

/** Catch uncaught JS errors and unhandled promise rejections. Call once at startup. */
export const installDevErrorLogging = () => {
  if (!import.meta.env.DEV) return;

  window.addEventListener('error', (event) => {
    reportDevError('js-error', event.message || 'Script error', event.error?.stack);
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    reportDevError(
      'unhandled-promise',
      reason instanceof Error ? reason.message : String(reason),
      reason instanceof Error ? reason.stack : undefined
    );
  });
};
