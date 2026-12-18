import { initMonitoring, reportError } from '../src/services/monitoring';

const mockLoad = jest.fn();
const mockInit = jest.fn();
const mockCapture = jest.fn();
jest.mock('@sentry/react-native', () => {
  mockLoad();
  return { init: mockInit, captureException: mockCapture };
});

test('without a DSN the SDK stays unloaded, even when an error is caught', () => {
  initMonitoring();
  reportError(Error('offline'));
  expect(mockLoad).not.toHaveBeenCalled();
  expect(mockCapture).not.toHaveBeenCalled();
});

test('optional initialization failures are harmless and reports contain only code locations', () => {
  mockInit.mockImplementationOnce(() => { throw Error('SDK unavailable'); });
  expect(() => initMonitoring('test')).not.toThrow();
  reportError(Error('offline'));
  expect(mockCapture).not.toHaveBeenCalled();
  initMonitoring('test');
  initMonitoring('test');
  expect(mockInit).toHaveBeenCalledTimes(2);
  const options = mockInit.mock.calls[1][0];
  expect(options).toMatchObject({ dsn: 'test', enableNative: false, sendDefaultPii: false });
  expect(options.beforeSend({ message: 'private' })).toBeNull();
  const result = options.beforeSend({
    message: 'private', user: { email: 'private' }, request: { url: 'private' },
    breadcrumbs: [{ message: 'private' }], extra: { note: 'private' },
    exception: { values: [{ type: 'private', value: 'private', stacktrace: {
      frames: [{ filename: 'private', function: 'private', lineno: 4, colno: 52 }],
    } }] },
  });
  expect(JSON.stringify(result)).not.toContain('private');
  expect(result.exception.values[0].stacktrace.frames[0]).toMatchObject({ lineno: 4, colno: 52 });
  reportError(Error('offline'));
  expect(mockCapture).toHaveBeenCalledTimes(1);
});
