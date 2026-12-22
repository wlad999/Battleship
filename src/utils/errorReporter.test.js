// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('reportClientError', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_WS_URL = 'wss://example.com';
    global.fetch = vi.fn(() => Promise.resolve({}));
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_WS_URL;
    vi.restoreAllMocks();
  });

  it('posts the error to the server /report as https', async () => {
    const { reportClientError } = await import('./errorReporter');
    reportClientError(new Error('boom'), 'test');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://example.com/report');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body).message).toBe('boom');
  });

  it('throttles repeated errors (no second post right away)', async () => {
    const { reportClientError } = await import('./errorReporter');
    reportClientError(new Error('one'));
    reportClientError(new Error('two'));
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('does nothing when no server is configured', async () => {
    delete process.env.NEXT_PUBLIC_WS_URL;
    const { reportClientError } = await import('./errorReporter');
    reportClientError(new Error('boom'));
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
