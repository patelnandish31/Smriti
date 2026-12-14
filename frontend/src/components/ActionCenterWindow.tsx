import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActionFeed } from './ActionCenter';
import { isTauri } from '../api';

/**
 * Standalone root for the separate desktop window (Tauri webview labelled
 * "action-center"). A frosted-glass card floating over the desktop: a fully
 * transparent native shell + the single rounded `.ac-glass` surface.
 *
 * The global body background is forced transparent here — otherwise the
 * app's solid page background paints full-bleed behind the card and looks
 * like a second window frame. Scoped to this route only (the main shell
 * never mounts this component).
 *
 * Independent companion to the main app — same backend, own lifecycle.
 * Esc / ✕ only HIDE it; the OS hotkey, tray or main window brings it
 * straight back, even when the main window is hidden.
 */
export const ActionCenterWindow: React.FC = () => {
  // Own theme state — this window has its own DOM, so it applies
  // `data-theme` itself. Shared localStorage key keeps it in sync with
  // the main window's Sidebar toggle (plus live `storage` updates).
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    (localStorage.getItem('smriti-theme') as 'light' | 'dark') || 'light'
  );
  // Mini mode: the card is shrunk to a floating logo widget (see
  // shrink/expand_action_center). Click restores, ✕ hides completely.
  const [mini, setMini] = useState(false);
  // Window motion: entrance replays on every reveal (focus), exit plays
  // before Esc/✕ hides the window.
  const [entering, setEntering] = useState(true);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('smriti-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'smriti-theme' && (e.newValue === 'light' || e.newValue === 'dark')) {
        setTheme(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const onFocus = () => {
      setExiting(false);
      // Restart the entrance animation on every reveal.
      setEntering(false);
      requestAnimationFrame(() => requestAnimationFrame(() => setEntering(true)));
    };
    const onBlur = () => setEntering(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useLayoutEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlBg: html.style.background,
      bodyBg: body.style.background,
      bodyMargin: body.style.margin,
    };
    html.style.background = 'transparent';
    body.style.background = 'transparent';
    body.style.margin = '0';
    return () => {
      html.style.background = prev.htmlBg;
      body.style.background = prev.bodyBg;
      body.style.margin = prev.bodyMargin;
    };
  }, []);

  // Esc / ✕ plays the exit animation first, then hides the window.
  const hideWindow = async () => {
    if (exiting) return;
    setExiting(true);
    await new Promise((r) => setTimeout(r, 170));
    if (isTauri()) {
      try {
        await (window as any).__TAURI_INTERNALS__.invoke('hide_action_center');
        return;
      } catch { /* fall through */ }
      try {
        await (window as any).__TAURI_INTERNALS__.invoke('close_window');
        return;
      } catch { /* fall through */ }
    }
    window.close();
  };

  const shrinkToLogo = async () => {
    if (isTauri()) {
      try { await (window as any).__TAURI_INTERNALS__.invoke('shrink_action_center'); } catch { /* fall through */ }
    }
    setMini(true);
  };

  const expandFromLogo = async () => {
    if (isTauri()) {
      try { await (window as any).__TAURI_INTERNALS__.invoke('expand_action_center'); } catch { /* fall through */ }
    }
    setMini(false);
  };

  // Draggable logo: drag only starts after the pointer actually moves, so a
  // plain click (no system drag capture swallowing it) reliably reopens.
  const dragState = useRef<{ x: number; y: number; dragging: boolean } | null>(null);

  const miniDown = (e: React.MouseEvent) => {
    dragState.current = { x: e.clientX, y: e.clientY, dragging: false };
    const move = (ev: MouseEvent) => {
      const s = dragState.current;
      if (!s || s.dragging) return;
      if (Math.hypot(ev.clientX - s.x, ev.clientY - s.y) > 6) {
        s.dragging = true;
        if (isTauri()) {
          try { (window as any).__TAURI_INTERNALS__.invoke('start_drag'); } catch { /* ignore */ }
        }
        window.removeEventListener('mousemove', move);
      }
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      const s = dragState.current;
      dragState.current = null;
      if (s && !s.dragging) void expandFromLogo();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // Floating logo widget — stays on screen until ✕/hotkey hides everything.
  if (mini) {
    return (
      <div
        onMouseDown={miniDown}
        title="Smriti — drag to move, click to reopen"
        className="ac-mini-pop"
        style={{
          height: '100vh', width: '100vw', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          background: 'transparent', overflow: 'hidden', cursor: 'pointer',
        }}
      >
        <img
          src="/blue_logo_png.png"
          alt="Smriti"
          draggable={false}
          style={{
            width: 52, height: 52, objectFit: 'contain',
            filter: 'drop-shadow(0 4px 12px rgba(0, 0, 0, 0.30))',
            pointerEvents: 'none',
          }}
        />
      </div>
    );
  }

  return (
    // The material fills the dedicated window; its rounded surface is the
    // only card, with no additional layout or inset wrapper.
    <div
      style={{
        height: '100vh', width: '100vw', boxSizing: 'border-box',
        background: 'transparent', overflow: 'hidden', borderRadius: 22,
      }}
    >
      <div className={`ac-glass${exiting ? ' ac-exit' : entering ? ' ac-enter' : ''}`}>
        <ActionFeed
          variant="window"
          onClose={hideWindow}
          onMinimize={shrinkToLogo}
          autoFocus
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        />
      </div>
    </div>
  );
};
