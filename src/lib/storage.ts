/**
 * Persistent storage. By default browsers may evict site data under storage
 * pressure (and Safari after 7 days without a visit for non-installed sites).
 * Asking for persistence tells the browser to keep Luna's IndexedDB unless the
 * user clears it themselves.
 */

export interface StorageStatus {
  /** Whether the browser supports the Storage API's persistence. */
  supported: boolean;
  /** Whether Luna's storage is currently protected from automatic eviction. */
  persisted: boolean;
  /** Bytes used by this site, when the browser reports it. */
  usage?: number;
  quota?: number;
}

function storageManager(): StorageManager | undefined {
  return typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persisted === 'function' ? navigator.storage : undefined;
}

export async function getStorageStatus(): Promise<StorageStatus> {
  const sm = storageManager();
  if (!sm) return { supported: false, persisted: false };
  try {
    const [persisted, estimate] = await Promise.all([sm.persisted(), typeof sm.estimate === 'function' ? sm.estimate().catch(() => undefined) : undefined]);
    return { supported: true, persisted, usage: estimate?.usage, quota: estimate?.quota };
  } catch {
    return { supported: true, persisted: false };
  }
}

/**
 * Ask the browser to keep Luna's data. Returns true when storage is (now) persistent.
 * Chrome/Edge decide silently (granted for installed apps and frequently used sites);
 * Firefox shows a permission prompt; Safari grants it to Home Screen apps.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  const sm = storageManager();
  if (!sm || typeof sm.persist !== 'function') return false;
  try {
    if (await sm.persisted()) return true;
    return await sm.persist();
  } catch {
    return false;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
