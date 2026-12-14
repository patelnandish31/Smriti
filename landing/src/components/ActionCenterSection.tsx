import { useEffect, useState } from 'react';
import { Moon, Minus, X, Search, CalendarClock, ListTodo } from 'lucide-react';

type TabId = 'follow_ups' | 'deadlines' | 'actions';

interface DummyItem {
  logo?: string;
  fallback?: 'deadline' | 'task';
  title: string;
  desc: string;
  time: string;
}

const GMAIL = '/logos/google-gmail-ios-app-logo_svgstack_com_71551787993681.svg';
const CHROME = '/logos/google-chrome-logo-icon_svgstack_com_28051787993765.svg';
const NOTION = '/logos/notion-logo_svgstack_com_37381787996026.svg';
const CHATGPT = '/logos/chat_gpt.svg';
const XLOGO = '/logos/X.png';

const DATA: Record<TabId, DummyItem[]> = {
  follow_ups: [
    { logo: GMAIL, title: 'Follow up: i need to apply…', desc: 'remind me to apply for the internship', time: '2 days ago' },
    { logo: GMAIL, title: 'Reply: Internship opportunity', desc: 'email: Internship opportunity…', time: '2 days ago' },
    { logo: XLOGO, title: 'Reply to SQLite thread', desc: 'x: WAL contention discussion…', time: '5h ago' },
  ],
  deadlines: [
    { fallback: 'deadline', title: 'Lease renewal agreement', desc: 'Draft due · landlord sent revised terms', time: 'Tomorrow' },
    { fallback: 'deadline', title: 'Q3 report figures', desc: 'Finance needs the numbers by Friday', time: 'in 3 days' },
  ],
  actions: [
    { logo: CHROME, title: 'Read: SQLite WAL guide', desc: 'browser: busy_timeout and single-writer…', time: '1h ago' },
    { logo: NOTION, title: 'Summarize sync notes', desc: 'notion: weekly page updated…', time: 'Yesterday' },
    { logo: CHATGPT, title: 'Ask about visa checklist', desc: 'agent: travel thread…', time: '2h ago' },
  ],
};

const TABS: { id: TabId; label: string }[] = [
  { id: 'follow_ups', label: 'Follow Ups' },
  { id: 'deadlines', label: 'Deadlines' },
  { id: 'actions', label: 'Actions' },
];

const isDarkTheme = () => document.documentElement.getAttribute('data-theme') === 'dark';

export const ActionCenterSection = () => {
  const [tab, setTab] = useState<TabId>('follow_ups');
  const [query, setQuery] = useState('');
  const [dark, setDark] = useState(isDarkTheme);

  useEffect(() => {
    const obs = new MutationObserver(() => setDark(isDarkTheme()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  const c = {
    card: dark ? '#131314' : '#ffffff',
    border: dark ? '#27272a' : '#e5e5e5',
    inset: dark ? '#1b1b1d' : '#f4f4f5',
    text: dark ? '#f5f5f5' : '#171717',
    sub: dark ? '#a1a1aa' : '#737373',
    faint: dark ? '#71717a' : '#a3a3a3',
    hoverBorder: dark ? '#52525b' : '#c8c8ce',
  };

  const q = query.trim().toLowerCase();
  const items = DATA[tab].filter(i =>
    !q || i.title.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q)
  );

  return (
    <section id="action-center" className="rv" style={{ background: '#fff', padding: '40px 0 96px' }}>
      <div className="wrap" style={{ maxWidth: 1360 }}>
        <div className="kicker"><span className="kicker-dot" />ACTION CENTER</div>
        <h2 className="serif" style={{ fontSize: 'clamp(28px, 4vw, 44px)', maxWidth: 600, lineHeight: 1.1, fontWeight: 400, letterSpacing: '-.03em', color: '#1a1a1a' }}>
          Everything that needs you,<br />in one floating card.
        </h2>
        <p style={{ fontSize: 15, color: '#52525b', marginTop: 14, lineHeight: 1.65, maxWidth: 520 }}>
          Smriti watches your inbox, tabs and chats, then surfaces follow-ups, deadlines and next actions —
          a spotlight companion that lives on your desktop, independent of the main app.
        </p>

        <div className="acsec-split" style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 64, alignItems: 'center', marginTop: 48 }}>
          {/* Left: copy */}
          <div>
            <h3 style={{ fontSize: 'clamp(22px, 3vw, 32px)', fontWeight: 400, lineHeight: 1.15, color: '#1a1a1a', marginBottom: 20, letterSpacing: '-.03em', fontFamily: 'Inter, system-ui, sans-serif' }}>
              Zero-touch triage for your day.
            </h3>
            <p style={{ fontSize: 15, color: '#52525b', lineHeight: 1.7, marginBottom: 16 }}>
              No more re-reading threads to remember what you owe whom. Every card links straight back to the
              memory it came from — the email, the chat, the page — with a remind-me and mark-done flow built in.
            </p>
            <p style={{ fontSize: 15, color: '#52525b', lineHeight: 1.7, marginBottom: 24 }}>
              Summon it from anywhere, minimize it to a floating logo, and keep working. It never quits with the main window.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {['Ctrl', 'Shift', 'Space'].map(k => (
                <kbd key={k} style={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 12, background: '#f4f4f5', border: '1px solid #e4e4e7', borderBottomWidth: 2, borderRadius: 6, padding: '3px 9px', color: '#27272a' }}>{k}</kbd>
              ))}
              <span style={{ fontSize: 13, color: '#71717a', marginLeft: 4 }}>to summon it anywhere</span>
            </div>
          </div>

          {/* Right: live mock of the floating card on wallpaper */}
          <div style={{
            position: 'relative', borderRadius: 28, overflow: 'hidden',
            background: `${dark ? "url('/dark-home-bg.png')" : "url('/light-home-bg.png')"} 50% 60% / cover no-repeat`,
            boxShadow: '0 24px 70px rgba(0,0,0,.12)',
            padding: '44px 20px', display: 'flex', justifyContent: 'center',
          }}>
            <div style={{
              width: 320, borderRadius: 20, overflow: 'hidden',
              background: c.card, border: `1px solid ${c.border}`,
              boxShadow: '0 8px 32px rgba(8,8,8,.36)',
              display: 'flex', flexDirection: 'column', maxHeight: 560,
            }}>
              {/* Topbar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px 4px', userSelect: 'none' }}>
                <img src="/assets/blue_logo_png.png" alt="Smriti" style={{ width: 26, height: 26, borderRadius: 7, objectFit: 'contain', flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13, fontWeight: 700, color: c.text }}>Action Center</span>
                <span style={{ display: 'flex', color: c.sub }}><Moon size={15} /></span>
                <span style={{ display: 'flex', color: c.sub }}><Minus size={15} /></span>
                <span style={{ display: 'flex', color: c.sub }}><X size={15} /></span>
              </div>
              {/* Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 12px 8px', padding: '9px 14px', background: c.inset, border: `1px solid ${c.border}`, borderRadius: 999 }}>
                <Search size={15} color={c.faint} style={{ flexShrink: 0 }} />
                <input
                  value={query} onChange={e => setQuery(e.target.value)} placeholder="Search actions…"
                  style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', fontSize: 14, color: c.text, fontFamily: 'inherit' }}
                />
                {query && (
                  <button onClick={() => setQuery('')} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: c.faint, display: 'flex', padding: 0 }}>
                    <X size={13} />
                  </button>
                )}
              </div>
              {/* Tabs */}
              <div style={{ display: 'flex', gap: 2, margin: '0 12px 8px', padding: 3, background: c.inset, border: `1px solid ${c.border}`, borderRadius: 11 }}>
                {TABS.map(t => (
                  <button
                    key={t.id} onClick={() => setTab(t.id)}
                    style={{
                      flex: 1, border: 'none', borderRadius: 8, padding: '6px 2px',
                      fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      background: tab === t.id ? (dark ? '#27272a' : '#ffffff') : 'transparent',
                      color: tab === t.id ? c.text : c.sub,
                      boxShadow: tab === t.id && !dark ? '0 1px 4px rgba(0,0,0,.12)' : 'none',
                    }}
                  >
                    {t.label} · {DATA[t.id].length}
                  </button>
                ))}
              </div>
              {/* Rows */}
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, padding: '0 12px 12px' }}>
                {items.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '24px 12px', fontSize: 13, fontWeight: 700, color: c.text }}>
                    You're clear for now.
                  </div>
                )}
                {items.map(a => (
                  <div key={a.title} style={{
                    display: 'flex', gap: 10, padding: '9px 10px', borderRadius: 12,
                    background: dark ? '#1b1b1d' : '#ffffff', border: `1px solid ${c.border}`,
                    cursor: 'pointer', transition: 'border-color .12s ease',
                  }}
                    onMouseEnter={e => (e.currentTarget.style.borderColor = c.hoverBorder)}
                    onMouseLeave={e => (e.currentTarget.style.borderColor = c.border)}
                  >
                    <span style={{ flexShrink: 0, alignSelf: 'center', display: 'flex' }}>
                      {a.logo
                        ? <img src={a.logo} alt="" style={{ width: 23, height: 23, objectFit: 'contain' }} />
                        : a.fallback === 'deadline'
                          ? <CalendarClock size={23} color={dark ? '#a1a1aa' : '#52525b'} />
                          : <ListTodo size={23} color={dark ? '#a1a1aa' : '#52525b'} />}
                    </span>
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: c.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.title}</span>
                      <span style={{ display: 'block', fontSize: 12, color: c.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 1 }}>{a.desc}</span>
                    </span>
                    <span style={{ fontSize: 11, color: c.faint, flexShrink: 0, alignSelf: 'center', whiteSpace: 'nowrap' }}>{a.time}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <style>{`
          @media (max-width: 900px) {
            .acsec-split { grid-template-columns: 1fr !important; gap: 36px !important; }
          }
        `}</style>
      </div>
    </section>
  );
};
