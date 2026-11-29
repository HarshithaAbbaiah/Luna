const MODE_KEY = 'luna:mode';

/** Only a non-sensitive flag ("demo" or not) is kept in localStorage. */
export function isDemoMode(): boolean {
  try {
    return localStorage.getItem(MODE_KEY) === 'demo';
  } catch {
    return false;
  }
}

export function setDemoMode(on: boolean): void {
  try {
    if (on) localStorage.setItem(MODE_KEY, 'demo');
    else localStorage.removeItem(MODE_KEY);
  } catch {
    /* storage unavailable – demo mode simply won't persist */
  }
}
