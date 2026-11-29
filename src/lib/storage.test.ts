import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatBytes, getStorageStatus, requestPersistentStorage } from './storage';

function stubStorage(opts: { persisted: boolean; grant?: boolean; throws?: boolean }) {
  const persist = vi.fn(async () => {
    if (opts.throws) throw new Error('nope');
    return opts.grant ?? false;
  });
  vi.stubGlobal('navigator', {
    storage: {
      persisted: vi.fn(async () => opts.persisted),
      persist,
      estimate: vi.fn(async () => ({ usage: 2048, quota: 1_000_000 })),
    },
  });
  return persist;
}

afterEach(() => vi.unstubAllGlobals());

describe('persistent storage', () => {
  it('reports unsupported browsers without throwing', async () => {
    vi.stubGlobal('navigator', {});
    expect(await getStorageStatus()).toEqual({ supported: false, persisted: false });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('does not ask again when already persisted', async () => {
    const persist = stubStorage({ persisted: true });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it('asks and returns the browser decision', async () => {
    stubStorage({ persisted: false, grant: true });
    expect(await requestPersistentStorage()).toBe(true);
    stubStorage({ persisted: false, grant: false });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('treats errors as not granted', async () => {
    stubStorage({ persisted: false, throws: true });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('reports status with usage', async () => {
    stubStorage({ persisted: true });
    expect(await getStorageStatus()).toEqual({ supported: true, persisted: true, usage: 2048, quota: 1_000_000 });
  });

  it('formats sizes', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
