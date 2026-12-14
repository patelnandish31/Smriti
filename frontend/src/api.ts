declare global {
  interface Window {
    /** Injected by the Tauri shell before any script runs when the engine
     * had to drift off the default port. Undefined in plain-browser dev. */
    __SMRITI_API_BASE__?: string;
  }
}

// Fallback matches SMRITI_PORT in backend/run_backend.py and PREFERRED_PORT
// in frontend/src-tauri/src/main.rs.
export const API_BASE = window.__SMRITI_API_BASE__ ?? 'http://127.0.0.1:18473';

export const apiUrl = (path: string) => `${API_BASE}${path}`;

export const isTauri = () => '__TAURI_INTERNALS__' in window;

/** Open an external URL: native browser via the Tauri shell, new tab in dev. */
export async function openExternal(url: string): Promise<void> {
  if (isTauri()) {
    try {
      await (window as any).__TAURI_INTERNALS__.invoke('open_url', { url });
      return;
    } catch {
      /* fall through to window.open */
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
