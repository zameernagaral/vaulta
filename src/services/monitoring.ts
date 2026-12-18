let capture: typeof import('@sentry/react-native').captureException | undefined;

export function initMonitoring(dsn?: string) {
  if (!dsn || capture) return;
  try {
    const sentry: typeof import('@sentry/react-native') = require('@sentry/react-native');
    sentry.init({
      dsn,
      // Native crash reports bypass the JavaScript privacy filter.
      enableNative: false,
      enableAutoSessionTracking: false,
      enableAutoPerformanceTracing: false,
      sendDefaultPii: false,
      sendClientReports: false,
      maxBreadcrumbs: 0,
      beforeSend(event) {
        // Errors, URLs and breadcrumbs may contain ledger or clipboard text.
        const frames = event.exception?.values?.[0]?.stacktrace?.frames;
        if (!frames?.length) return null;
        return {
          type: event.type,
          event_id: event.event_id,
          timestamp: event.timestamp,
          release: event.release,
          platform: 'javascript',
          level: 'error',
          exception: {
            values: [{
              type: 'Error',
              stacktrace: {
                frames: frames.map(({ lineno, colno }) => ({
                  filename: 'index.android.bundle',
                  lineno,
                  colno,
                })),
              },
            }],
          },
        };
      },
    });
    capture = sentry.captureException;
  } catch {
    // Optional diagnostics must never block startup.
  }
}

export function reportError(error: Error) {
  capture?.(error);
}
