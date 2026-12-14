import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Bell, Check, ChevronRight, Loader2, Minus, Moon, Search, Sun, X,
} from 'lucide-react';
import { API_BASE } from '../api';
import { SourceLogo } from './SourceLogo';

/* ── Types ─────────────────────────────────────────────────────────── */
export interface ActionItem {
  id: string;
  type: string;
  title: string;
  description: string;
  status: string;
  section: 'follow_ups' | 'deadlines' | 'actions';
  source_type: string;
  person_name?: string | null;
  deadline?: string | null;
  remind_at?: string | null;
  priority: string;
  confidence: number;
  reason?: string;
  created_at?: string;
  context?: {
    memory_id: string;
    source: string;
    memory_title: string;
    excerpt: string;
    timestamp: string;
  } | null;
}

interface Groups {
  follow_ups: ActionItem[];
  deadlines: ActionItem[];
  actions: ActionItem[];
  count: number;
}

export type FeedVariant = 'modal' | 'page' | 'window';

/** Build marker shown subtly in the floating window footer — proves from a
 * screenshot exactly which frontend code is rendering the card. */
export const ACTION_CENTER_BUILD = '2026-09-26-glass-tint';

/* ── Helpers ───────────────────────────────────────────────────────── */
function relTime(iso?: string | null): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const diff = t - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const hours = Math.round(abs / 3600000);
  const days = Math.round(abs / 86400000);
  if (mins < 60) return diff < 0 ? `${mins}m ago` : `in ${mins}m`;
  if (hours < 24) return diff < 0 ? `${hours}h ago` : `in ${hours}h`;
  if (days === 0) return 'Today';
  if (days === 1) return diff < 0 ? 'Yesterday' : 'Tomorrow';
  if (days < 7) return diff < 0 ? `${days} days ago` : `in ${days} days`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function fmtDeadline(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${date} · ${time}`;
}

const REMIND_PRESETS: { label: string; at: () => Date }[] = [
  { label: 'In 1 hour', at: () => new Date(Date.now() + 3600e3) },
  { label: 'In 3 hours', at: () => new Date(Date.now() + 3 * 3600e3) },
  { label: 'Tonight', at: () => { const d = new Date(); d.setHours(21, 0, 0, 0); return d; } },
  { label: 'Tomorrow', at: () => { const d = new Date(Date.now() + 864e5); d.setHours(10, 0, 0, 0); return d; } },
  { label: 'In 2 days', at: () => { const d = new Date(Date.now() + 2 * 864e5); d.setHours(10, 0, 0, 0); return d; } },
  { label: 'Next week', at: () => { const d = new Date(Date.now() + 7 * 864e5); d.setHours(10, 0, 0, 0); return d; } },
];

/* ── Shared feed: sections + cards + detail + remind ───────────────── */
export const ActionFeed: React.FC<{
  variant: FeedVariant;
  onOpenMemory?: (id: string) => void;
  onClose?: () => void;
  autoFocus?: boolean;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onMinimize?: () => void;
}> = ({ variant, onOpenMemory, onClose, autoFocus, theme, onToggleTheme, onMinimize }) => {
  const isDark = theme === 'dark';
  const [groups, setGroups] = useState<Groups | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ActionItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [focusIdx, setFocusIdx] = useState(0);
  const [showRemind, setShowRemind] = useState(false);
  const [customAt, setCustomAt] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'follow_ups' | 'deadlines' | 'actions'>('follow_ups');
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const isPage = variant === 'page';

  const fetchActions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/actions?status=active&limit=100`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setGroups(await res.json());
    } catch {
      setError('Could not reach Smriti. Is the backend running?');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActions();
    if (autoFocus) setTimeout(() => searchRef.current?.focus(), 120);
  }, [fetchActions, autoFocus]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const flat = useMemo(() => {
    const all = [
      ...(groups?.follow_ups ?? []),
      ...(groups?.deadlines ?? []),
      ...(groups?.actions ?? []),
    ];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((a) =>
      `${a.title} ${a.description} ${a.person_name ?? ''}`.toLowerCase().includes(q));
  }, [groups, query]);

  const q = query.trim().toLowerCase();
  const filt = (xs: ActionItem[]) => q
    ? xs.filter((a) => `${a.title} ${a.description}`.toLowerCase().includes(q)) : xs;

  const tabItems = useCallback((id: 'follow_ups' | 'deadlines' | 'actions') => filt(
    id === 'follow_ups' ? groups?.follow_ups ?? []
      : id === 'deadlines' ? groups?.deadlines ?? []
        : groups?.actions ?? [],
  ), [groups, query]); // eslint-disable-line react-hooks/exhaustive-deps

  // Visible rows: modal/page navigate the whole feed; the glass window
  // navigates the active tab (or flat search results while filtering).
  const visible = useMemo(() => {
    if (variant !== 'window' || q) return flat;
    return tabItems(activeTab);
  }, [variant, q, flat, tabItems, activeTab]);

  // Jump to the first non-empty tab when data arrives.
  useEffect(() => {
    if (!groups || variant !== 'window') return;
    const counts = {
      follow_ups: groups.follow_ups.length,
      deadlines: groups.deadlines.length,
      actions: groups.actions.length,
    } as const;
    if (counts[activeTab] === 0) {
      const first = (Object.keys(counts) as (keyof typeof counts)[])
        .find((k) => counts[k] > 0);
      if (first) setActiveTab(first);
    }
  }, [groups, variant]); // eslint-disable-line react-hooks/exhaustive-deps

  const openDetail = useCallback(async (a: ActionItem) => {
    setSelected(a);
    setShowRemind(false);
    setDetailLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/actions/${a.id}`);
      if (res.ok) setSelected(await res.json());
    } catch { /* preview row is enough */ }
    finally { setDetailLoading(false); }
  }, []);

  const mutate = useCallback(async (
    id: string, path: string, body?: Record<string, unknown>, doneMsg?: string,
  ) => {
    try {
      const res = await fetch(`${API_BASE}/api/actions/${id}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) throw new Error();
      setToast(doneMsg ?? 'Done');
      setSelected(null);
      fetchActions();
    } catch {
      setToast('Something went wrong');
    }
  }, [fetchActions]);

  const setReminder = useCallback(async (id: string, at: Date) => {
    await mutate(id, '/remind', { remind_at: at.toISOString() }, 'Reminder set');
    setShowRemind(false);
  }, [mutate]);

  /* Keyboard: ↑↓ navigate · Enter open · Esc back/close · D done · R remind */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showRemind) setShowRemind(false);
        else if (selected) setSelected(null);
        else if (!isPage) onClose?.();
        return;
      }
      if (selected) {
        if (e.key === 'd' || e.key === 'D') mutate(selected.id, '/complete', undefined, 'Marked done');
        if (e.key === 'r' || e.key === 'R') setShowRemind((s) => !s);
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); setFocusIdx((i) => Math.min(i + 1, visible.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setFocusIdx((i) => Math.max(i - 1, 0)); }
      if (e.key === 'Enter' && visible[focusIdx]) openDetail(visible[focusIdx]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, showRemind, visible, focusIdx, isPage, onClose, openDetail, mutate]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${focusIdx}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [focusIdx]);

  const overdue = (a: ActionItem) =>
    a.deadline ? new Date(a.deadline).getTime() < Date.now() : false;

  const startDrag = (e?: React.MouseEvent) => {
    // Never hijack interactive elements: a mousedown inside a drag region
    // must not swallow button/input clicks (e.g. the ✕ button).
    const t = e?.target as HTMLElement | undefined;
    if (t && t.closest('button, input, textarea, select, a')) return;
    if ('__TAURI_INTERNALS__' in window) {
      try { (window as any).__TAURI_INTERNALS__.invoke('start_drag'); } catch { /* browser */ }
    }
  };

  const minimizeWindow = () => {
    if ('__TAURI_INTERNALS__' in window) {
      try { (window as any).__TAURI_INTERNALS__.invoke('minimize_window'); } catch { /* browser */ }
    }
  };

  const card = (a: ActionItem, idx: number) => (
    <button
      key={a.id}
      data-idx={idx}
      onClick={() => openDetail(a)}
      onMouseEnter={() => setFocusIdx(idx)}
      style={{
        display: 'flex', gap: '10px', width: '100%', maxWidth: '100%',
        minWidth: 0, overflow: 'hidden', textAlign: 'left',
        padding: '10px 12px', borderRadius: 'var(--radius-md)',
        border: `1px solid ${focusIdx === idx ? (isDark ? '#52525b' : '#c8c8ce') : 'var(--border)'}`,
        background: focusIdx === idx ? 'var(--surface-secondary)' : 'var(--surface)',
        cursor: 'pointer', transition: 'border-color 0.12s ease, background 0.12s ease',
      }}
    >
      <span style={{ flexShrink: 0, alignSelf: 'center', display: 'flex' }}>
        <SourceLogo source={a.source_type} type={a.type} size={23} />
      </span>
      <span style={{ minWidth: 0, maxWidth: '100%', flex: 1 }}>
        <span style={{
          display: 'block', fontSize: 13, fontWeight: 600,
          color: 'var(--text-primary)', overflow: 'hidden',
          textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%',
        }}>
          {a.title}
          {a.priority === 'urgent' && (
            <span style={{
              display: 'inline-block', width: 6, height: 6, borderRadius: '50%',
              background: 'var(--warning)', marginLeft: 6, verticalAlign: 'middle',
            }} title="Urgent" />
          )}
        </span>
        {a.description && (
          <span style={{
            display: 'block', fontSize: 12, color: 'var(--text-secondary)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            maxWidth: '100%', marginTop: 1,
          }}>
            {a.description}
          </span>
        )}
        <span style={{ display: 'block', fontSize: 11, color: overdue(a) ? 'var(--warning)' : 'var(--text-tertiary)', marginTop: 2 }}>
          {a.section === 'deadlines' && a.deadline
            ? (overdue(a) ? `Deadline passed · ${fmtDeadline(a.deadline)}` : fmtDeadline(a.deadline))
            : (relTime(a.remind_at ?? a.deadline ?? a.created_at) || a.status)}
        </span>
      </span>
      <ChevronRight size={14} color="var(--text-tertiary)" style={{ flexShrink: 0, alignSelf: 'center' }} />
    </button>
  );

  const section = (title: string, items: ActionItem[]) => {
    if (!items.length) return null;
    return (
      <div key={title}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-tertiary)', margin: '10px 2px 6px' }}>
          {title}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {items.map((a) => card(a, flat.indexOf(a)))}
        </div>
      </div>
    );
  };

  /* ── Standalone glass window (Spotlight-style): search on top, section
     tabs in one row, cards of the active section below ── */
  const TABS = [
    { id: 'follow_ups' as const, label: 'Follow Ups' },
    { id: 'deadlines' as const, label: 'Deadlines' },
    { id: 'actions' as const, label: 'Actions' },
  ];

  const rowTime = (a: ActionItem) =>
    a.section === 'deadlines' && a.deadline
      ? (overdue(a) ? `Deadline passed · ${fmtDeadline(a.deadline)}` : fmtDeadline(a.deadline))
      : (relTime(a.remind_at ?? a.deadline ?? a.created_at) || a.status);

  const glassRow = (a: ActionItem, idx: number) => (
    <button
      key={a.id}
      data-idx={idx}
      onClick={() => openDetail(a)}
      onMouseEnter={() => setFocusIdx(idx)}
      className={`ac-row${focusIdx === idx ? ' focused' : ''}`}
      style={{ minWidth: 0, maxWidth: '100%', overflow: 'hidden' }}
    >
      <span style={{ flexShrink: 0, alignSelf: 'center', display: 'flex' }}>
        <SourceLogo source={a.source_type} type={a.type} size={23} />
      </span>
      <span style={{ minWidth: 0, maxWidth: '100%', flex: 1 }}>
        <span style={{
          display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-primary)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          maxWidth: '100%',
        }}>
          {a.title}
          {a.priority === 'urgent' && (
            <span style={{
              display: 'inline-block', width: 6, height: 6, borderRadius: '50%',
              background: 'var(--warning)', marginLeft: 6, verticalAlign: 'middle',
            }} title="Urgent" />
          )}
        </span>
        <span style={{
          display: 'block', fontSize: 12, color: 'var(--text-secondary)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          maxWidth: '100%', marginTop: 1,
        }}>
          {a.description || a.source_type}
        </span>
      </span>
      <span style={{
        fontSize: 11, color: overdue(a) ? 'var(--warning)' : 'var(--text-tertiary)',
        flexShrink: 0, alignSelf: 'center', whiteSpace: 'nowrap',
      }}>
        {rowTime(a)}
      </span>
    </button>
  );

  const glassDetailBody = (a: ActionItem) => (
    <div className="ac-detail" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <span style={{ flexShrink: 0, alignSelf: 'center', display: 'flex' }}>
          <SourceLogo source={a.source_type} type={a.type} size={25} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{a.title}</div>
          {a.description && (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.5 }}>{a.description}</div>
          )}
        </div>
      </div>

      {a.reason && (
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', background: isDark ? 'var(--surface-secondary)' : '#f4f4f5', border: isDark ? '1px solid var(--border)' : '1px solid #e5e5e5', borderRadius: 10, padding: '8px 10px', lineHeight: 1.5 }}>
          <strong style={{ color: 'var(--text-primary)' }}>Why: </strong>{a.reason}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: 'var(--text-secondary)' }}>
        {a.context && (
          <div><span style={{ color: 'var(--text-tertiary)' }}>Source · </span>
            {a.context.source}{a.person_name ? ` · ${a.person_name}` : ''}
            {' · '}{new Date(a.context.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </div>
        )}
        {a.deadline && (
          <div style={{ color: overdue(a) ? 'var(--warning)' : undefined }}>
            <span style={{ color: 'var(--text-tertiary)' }}>Deadline · </span>
            {fmtDeadline(a.deadline)}{overdue(a) ? ' (passed)' : ''}
          </div>
        )}
        {a.remind_at && (
          <div><span style={{ color: 'var(--text-tertiary)' }}>Reminder · </span>{fmtDeadline(a.remind_at)}</div>
        )}
        {a.context?.excerpt && (
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', lineHeight: 1.5, borderLeft: '2px solid var(--border-focus)', paddingLeft: 8 }}>
            “{a.context.excerpt.slice(0, 220)}{a.context.excerpt.length > 220 ? '…' : ''}”
          </div>
        )}
      </div>

      {showRemind ? (
        <div style={{ border: isDark ? '1px solid var(--border)' : '1px solid #e5e5e5', background: isDark ? 'var(--surface-secondary)' : '#f7f7f8', borderRadius: 10, padding: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Bell size={13} /> Remind me
          </div>
          {REMIND_PRESETS.map((p) => (
            <button key={p.label} onClick={() => setReminder(a.id, p.at())}
              style={{ display: 'block', width: '100%', textAlign: 'left', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 13, color: 'var(--text-primary)', padding: '6px 8px', borderRadius: 6, fontFamily: 'inherit' }}>
              {p.label}
            </button>
          ))}
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <input type="datetime-local" value={customAt} onChange={(e) => setCustomAt(e.target.value)}
              style={{ flex: 1, minWidth: 0, fontSize: 12, padding: '6px 8px', borderRadius: 6, border: isDark ? '1px solid var(--border)' : '1px solid #e5e5e5', background: isDark ? 'var(--bg)' : '#ffffff', color: 'var(--text-primary)', colorScheme: isDark ? 'dark' : 'light' }} />
            <button disabled={!customAt} onClick={() => customAt && setReminder(a.id, new Date(customAt))}
              style={{ fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 6, border: isDark ? '1px solid var(--border)' : '1px solid #e5e5e5', background: isDark ? 'var(--surface-secondary)' : '#f4f4f5', color: 'var(--text-primary)', cursor: 'pointer', opacity: customAt ? 1 : 0.5 }}>
              Set
            </button>
          </div>
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={() => setShowRemind((s) => !s)}
          style={{ flex: 1, padding: '8px 10px', borderRadius: 10, border: isDark ? '1px solid var(--border)' : '1px solid #e5e5e5', background: isDark ? 'var(--surface-secondary)' : '#f4f4f5', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: 'inherit' }}>
          <Bell size={14} /> Remind me
        </button>
        <button onClick={() => mutate(a.id, '/complete', undefined, 'Marked done')}
          style={{ flex: 1, padding: '8px 10px', borderRadius: 10, border: 'none', background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: 'inherit' }}>
          <Check size={14} /> Mark as done
        </button>
      </div>
    </div>
  );

  if (variant === 'window') {
    return (
      <>
        {/* Slim drag strip with brand + window controls */}
        <div className="ac-topbar" data-tauri-drag-region onMouseDown={startDrag}>
          <img src="/blue_logo_png.png" alt="Smriti" style={{ width: 26, height: 26, borderRadius: 7, objectFit: 'contain', flexShrink: 0 }} />
          <span style={{
            flex: 1, minWidth: 0, display: 'block', overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            fontSize: 13, fontWeight: 700, color: 'var(--text-primary)',
          }}>
            Action Center
          </span>
          {selected && (
            <button onClick={() => setSelected(null)} title="Back (Esc)"
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontFamily: 'inherit', flexShrink: 0 }}>
              <ArrowLeft size={14} /> Back
            </button>
          )}
          {onToggleTheme && (
            <button onClick={onToggleTheme} title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', padding: 2, flexShrink: 0 }}>
              {isDark ? <Sun size={15} color="#facc15" /> : <Moon size={15} />}
            </button>
          )}
          <button onClick={onMinimize ?? minimizeWindow} title="Minimize to logo"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', padding: 2, flexShrink: 0 }}>
            <Minus size={15} />
          </button>
          <button onClick={onClose} title="Hide (Esc)"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', padding: 2, flexShrink: 0 }}>
            <X size={15} />
          </button>
        </div>

        {/* Search bar */}
        <div className="ac-search">
          <Search size={15} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setFocusIdx(0); }}
            placeholder="Search actions…"
          />
          {query && (
            <button onClick={() => setQuery('')} title="Clear"
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', display: 'flex' }}>
              <X size={13} />
            </button>
          )}
        </div>

        {selected ? (
          <>
            <div ref={listRef} className="ac-list">
              {detailLoading && !selected.context ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
                  <Loader2 size={18} className="spin" color="var(--text-tertiary)" />
                </div>
              ) : glassDetailBody(selected)}
            </div>
            
          </>
        ) : (
          <>
            {/* Section tabs in one row */}
            {!q && (
              <div className="ac-tabs" data-tauri-drag-region onMouseDown={startDrag}>
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => { setActiveTab(t.id); setFocusIdx(0); }}
                    className={`ac-tab${activeTab === t.id ? ' active' : ''}`}
                  >
                    {t.label} · {tabItems(t.id).length}
                  </button>
                ))}
              </div>
            )}
            <div ref={listRef} className="ac-list">
              {loading ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 28, color: 'var(--text-tertiary)', fontSize: 13 }}>
                  <Loader2 size={16} className="spin" /> Loading…
                </div>
              ) : error ? (
                <div style={{ textAlign: 'center', padding: 28, fontSize: 13, color: 'var(--text-secondary)' }}>
                  {error}
                  <div><button onClick={fetchActions} style={{ marginTop: 10, fontSize: 12, padding: '6px 12px', borderRadius: 8, border: isDark ? '1px solid var(--border)' : '1px solid #e5e5e5', background: isDark ? 'var(--surface-secondary)' : '#f4f4f5', color: 'var(--text-primary)', cursor: 'pointer', fontFamily: 'inherit' }}>Retry</button></div>
                </div>
              ) : !visible.length ? (
                <div style={{ textAlign: 'center', padding: '28px 12px' }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {q ? 'No matches' : "You're clear for now."}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>
                    {q ? 'Try a different filter.' : 'Smriti will surface actions when they appear.'}
                  </div>
                </div>
              ) : (
                <>
                  {q && (
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-tertiary)', margin: '2px 2px 0' }}>
                      {visible.length} result{visible.length === 1 ? '' : 's'}
                    </div>
                  )}
                  {visible.map((a) => glassRow(a, visible.indexOf(a)))}
                </>
              )}
            </div>
            
          </>
        )}

        {toast && (
          <div style={{
            position: 'absolute', bottom: 40, left: '50%', transform: 'translateX(-50%)',
            fontSize: 12, fontWeight: 600, color: 'var(--on-accent)', background: 'var(--text-primary)',
            padding: '7px 14px', borderRadius: 999, whiteSpace: 'nowrap', zIndex: 5,
          }}>
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1, position: 'relative' }}>
      {/* Header — modal only (page has its own title, window has its topbar) */}
      {variant === 'modal' && (
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '12px 14px 10px', borderBottom: '1px solid var(--border)',
            userSelect: 'none',
          }}
        >
          <img src="/blue_logo_png.png" alt="Smriti" style={{ width: 24, height: 24, borderRadius: 6, objectFit: 'contain' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.2 }}>Smriti</div>
            {!selected && (
              <div style={{ fontSize: 11, color: 'var(--text-tertiary)', lineHeight: 1.3 }}>
                Things that need your attention
              </div>
            )}
          </div>
          {selected ? (
            <button onClick={() => setSelected(null)} title="Back (Esc)"
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
              <ArrowLeft size={14} /> Back
            </button>
          ) : (
            <button onClick={onClose} title="Close (Esc)"
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {/* ── Detail view (same window) ── */}
      {selected ? (
        <div style={{ padding: 16, overflowY: 'auto' }}>
          {detailLoading && !selected.context ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
              <Loader2 size={18} className="spin" color="var(--text-tertiary)" />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {isPage && (
                <button onClick={() => setSelected(null)}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, alignSelf: 'flex-start', padding: 0 }}>
                  <ArrowLeft size={14} /> Back to actions
                </button>
              )}
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span style={{ flexShrink: 0, alignSelf: 'center', display: 'flex' }}>
                  <SourceLogo source={selected.source_type} type={selected.type} size={25} />
                </span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{selected.title}</div>
                  {selected.description && (
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.5 }}>{selected.description}</div>
                  )}
                </div>
              </div>

              {selected.reason && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', background: 'var(--surface-secondary)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '8px 10px', lineHeight: 1.5 }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Why Smriti created this: </strong>
                  {selected.reason}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
                {selected.context && (
                  <div style={{ color: 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Source · </span>
                    {selected.context.source}
                    {selected.person_name ? ` · ${selected.person_name}` : ''}
                    {' · '}{new Date(selected.context.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </div>
                )}
                {selected.deadline && (
                  <div style={{ color: overdue(selected) ? 'var(--warning)' : 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Deadline · </span>
                    {fmtDeadline(selected.deadline)}{overdue(selected) ? ' (passed)' : ''}
                  </div>
                )}
                {selected.remind_at && (
                  <div style={{ color: 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Reminder · </span>
                    {fmtDeadline(selected.remind_at)}
                  </div>
                )}
                <div style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Status · </span>{selected.status}
                </div>
                {selected.context?.excerpt && (
                  <button
                    onClick={() => { onOpenMemory?.(selected.context!.memory_id); if (!isPage) onClose?.(); }}
                    style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', fontSize: 12, color: 'var(--accent)', textAlign: 'left' }}
                  >
                    View original memory →
                  </button>
                )}
              </div>

              {showRemind ? (
                <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Bell size={13} /> Remind me
                  </div>
                  {REMIND_PRESETS.map((p) => (
                    <button key={p.label} onClick={() => setReminder(selected.id, p.at())}
                      style={{ display: 'block', width: '100%', textAlign: 'left', background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 13, color: 'var(--text-primary)', padding: '6px 8px', borderRadius: 6 }}>
                      {p.label}
                    </button>
                  ))}
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <input type="datetime-local" value={customAt} onChange={(e) => setCustomAt(e.target.value)}
                      style={{ flex: 1, fontSize: 12, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-primary)' }} />
                    <button disabled={!customAt} onClick={() => customAt && setReminder(selected.id, new Date(customAt))}
                      style={{ fontSize: 12, fontWeight: 600, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--surface-secondary)', cursor: 'pointer', opacity: customAt ? 1 : 0.5 }}>
                      Set
                    </button>
                  </div>
                </div>
              ) : null}

              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setShowRemind((s) => !s)}
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--surface-secondary)', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Bell size={14} /> Remind me
                </button>
                <button onClick={() => mutate(selected.id, '/complete', undefined, 'Marked done')}
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Check size={14} /> Mark as done
                </button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center' }}>
                D done · R remind · Esc back
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div style={{ padding: isPage ? '12px 0 0' : '10px 12px 0' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} color="var(--text-tertiary)" style={{ position: 'absolute', left: 10, top: 9 }} />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setFocusIdx(0); }}
                placeholder="Filter actions…"
                style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px 7px 30px', fontSize: 13, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-primary)', outline: 'none' }}
              />
            </div>
          </div>

          <div ref={listRef} style={{ padding: isPage ? '4px 0 14px' : '4px 12px 14px', overflowY: 'auto' }}>
            {loading ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 28, color: 'var(--text-tertiary)', fontSize: 13 }}>
                <Loader2 size={16} className="spin" /> Loading actions…
              </div>
            ) : error ? (
              <div style={{ textAlign: 'center', padding: 28, fontSize: 13, color: 'var(--text-secondary)' }}>
                {error}
                <div><button onClick={fetchActions} style={{ marginTop: 10, fontSize: 12, padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-secondary)', cursor: 'pointer' }}>Retry</button></div>
              </div>
            ) : !flat.length ? (
              <div style={{ textAlign: 'center', padding: '28px 12px' }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {query ? 'No matches' : "You're clear for now."}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4, lineHeight: 1.5 }}>
                  {query ? 'Try a different filter.' : 'Nothing needs your attention.\nSmriti will surface important actions when they appear.'}
                </div>
              </div>
            ) : (
              <>
                {query
                  ? <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>{flat.map((a) => card(a, flat.indexOf(a)))}</div>
                  : <>
                    {section('Follow Ups', filt(groups?.follow_ups ?? []))}
                    {section('Deadlines', filt(groups?.deadlines ?? []))}
                    {section('Actions', filt(groups?.actions ?? []))}
                  </>}
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center', marginTop: 12 }}>
                  ↑↓ navigate · Enter open · Esc {isPage ? 'back' : 'close'}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {toast && (
        <div style={{
          position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)',
          fontSize: 12, fontWeight: 600, color: 'var(--on-accent)', background: 'var(--text-primary)',
          padding: '7px 14px', borderRadius: 999, boxShadow: 'var(--shadow-modal)', whiteSpace: 'nowrap',
        }}>
          {toast}
        </div>
      )}
    </div>
  );
};

/* ── Floating modal wrapper (browser fallback / quick view) ─────────── */
export const ActionCenter: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onOpenMemory?: (id: string) => void;
}> = ({ isOpen, onClose, onOpenMemory }) => {
  if (!isOpen) return null;
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.35)',
        zIndex: 9998, display: 'flex', alignItems: 'flex-start',
        justifyContent: 'center', paddingTop: '12vh',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 460, maxHeight: '72vh', display: 'flex',
          flexDirection: 'column', background: 'var(--surface)',
          border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-modal)', overflow: 'hidden',
          animation: 'fade-in 0.14s ease-out',
        }}
      >
        <ActionFeed variant="modal" onOpenMemory={onOpenMemory} onClose={onClose} autoFocus />
      </div>
    </div>
  );
};
