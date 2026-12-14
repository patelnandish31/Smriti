import { useState, useEffect } from 'react';
import { Mail, Cpu, MessageSquare, Check, Loader2, Bookmark } from 'lucide-react';

type Tab = 'gmail' | 'x' | 'claude' | 'chatgpt';

const XIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
  </svg>
);

const logoFiles = [
  ['ChatGPT', 'chatgpt', '/logos/chat_gpt.svg'],
  ['Claude', 'claude', '/logos/claude-app-logo_svgstack_com_36991787993474.svg'],
  ['Gmail', 'gmail', '/logos/google-gmail-ios-app-logo_svgstack_com_71551787993681.svg'],
  ['X', 'x', '/logos/X.png'],
  ['Codex', 'codex', '/logos/Codex_OpenAi.png'],
  ['VS Code', 'vscode', '/logos/visual-studio-code-logo_svgstack_com_31541787994215.svg'],
  ['Copilot', 'copilot', '/logos/copilot-app-logo_svgstack_com_36941787993498.svg'],
  ['Gemini', 'gemini', '/logos/gemini-app-logo_svgstack_com_37161787993549.svg'],
] as const;

const dockKeys = new Set(['chatgpt', 'gmail', 'claude', 'codex', 'vscode', 'copilot', 'gemini', 'x']);

/* ── Small inline toast (Gmail) ── */
const SmritiInline = ({ text }: { text: string }) => (
  <div style={{
    position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
    background: '#0a0a0a', color: '#fff', borderRadius: 99,
    padding: '5px 14px', fontSize: 12, fontWeight: 600,
    boxShadow: '0 4px 14px rgba(0,0,0,0.15)',
    display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
    animation: 'smritiFade 0.25s ease-out', zIndex: 10
  }}>
    <Check size={12} />
    {text}
  </div>
);

/* ── Cursor overlay ── */
const Cursor = ({ top, left }: { top: string; left: string }) => (
  <div style={{ position: 'absolute', top, left, transform: 'translate(0, -2px)', zIndex: 20, pointerEvents: 'none', animation: 'cursorMove 1s cubic-bezier(0.25,0.1,0.25,1) forwards' }}>
    <svg width="18" height="20" viewBox="0 0 18 20" fill="none" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))' }}>
      <path d="M1 1L1 17L5 13L8 19L11 18L8 12L14 12L1 1Z" fill="#fff" stroke="#0a0a0a" strokeWidth="1.5" />
    </svg>
  </div>
);

export const DemoSection = () => {
  const [tab, setTab] = useState<Tab>('gmail');

  /* Auto-rotate tabs - slow so users can read */
  useEffect(() => {
    const tabs: Tab[] = ['gmail', 'x', 'claude', 'chatgpt'];
    let idx = 0;
    const t = setInterval(() => {
      idx = (idx + 1) % tabs.length;
      setTab(tabs[idx]);
    }, 25000);
    return () => clearInterval(t);
  }, []);

  /* Gmail auto-animation */
  const [gmailPhase, setGmailPhase] = useState<'idle'|'moving'|'clicking'|'saving'|'done'>('idle');

  /* X auto-animation */
  const [xPhase, setXPhase] = useState<'idle'|'moving'|'clicking'|'saving'|'done'>('idle');

  /* Claude auto-animation */
  const [claudeText, setClaudeText] = useState('');
  const [claudePhase, setClaudePhase] = useState<'idle'|'typing'|'tool'|'answering'|'done'>('idle');

  /* ChatGPT auto-animation */
  const [gptText, setGptText] = useState('');
  const [gptPhase, setGptPhase] = useState<'idle'|'typing'|'tool'|'answering'|'done'>('idle');

  /* Gmail auto-play sequence - loops */
  useEffect(() => {
    if (tab !== 'gmail') { setGmailPhase('idle'); return; }
    setGmailPhase('moving');
    let t1: ReturnType<typeof setTimeout>, t2: ReturnType<typeof setTimeout>, t3: ReturnType<typeof setTimeout>, t4: ReturnType<typeof setTimeout>;
    const loop = () => {
      setGmailPhase('moving');
      t1 = setTimeout(() => {
        setGmailPhase('clicking');
        t2 = setTimeout(() => {
          setGmailPhase('saving');
          t3 = setTimeout(() => {
            setGmailPhase('done');
            t4 = setTimeout(() => {
              setGmailPhase('idle');
              setTimeout(loop, 1500);
            }, 3000);
          }, 1800);
        }, 1200);
      }, 1000);
    };
    loop();
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, [tab]);

  /* X auto-play sequence - loops */
  useEffect(() => {
    if (tab !== 'x') { setXPhase('idle'); return; }
    setXPhase('moving');
    let t1: ReturnType<typeof setTimeout>, t2: ReturnType<typeof setTimeout>, t3: ReturnType<typeof setTimeout>, t4: ReturnType<typeof setTimeout>;
    const loop = () => {
      setXPhase('moving');
      t1 = setTimeout(() => {
        setXPhase('clicking');
        t2 = setTimeout(() => {
          setXPhase('saving');
          t3 = setTimeout(() => {
            setXPhase('done');
            t4 = setTimeout(() => {
              setXPhase('idle');
              setTimeout(loop, 1500);
            }, 2600);
          }, 1500);
        }, 1000);
      }, 800);
    };
    loop();
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, [tab]);

  /* Claude auto-play */
  useEffect(() => {
    if (tab !== 'claude') { setClaudeText(''); setClaudePhase('idle'); return; }
    const prompt = 'How do I fix WAL lock contention in SQLite?';
    const answer = 'Based on your bookmarked tweet from @SQLiteOfficial and the Claude session saved 14:02:\n\n1. The FTS5 trigger is creating concurrent writers.\n2. Add busy_timeout = 5000ms to your connection.\n3. Route all writes through a single-writer queue.';
    let i = 0; setClaudePhase('typing');
    const ti = setInterval(() => {
      i++;
      setClaudeText(prompt.slice(0, i));
      if (i >= prompt.length) { clearInterval(ti); setClaudePhase('tool'); setTimeout(() => { setClaudePhase('answering'); let j = 0; const ai = setInterval(() => { j += 2; setClaudeText(answer.slice(0, j)); if (j >= answer.length) { clearInterval(ai); setClaudePhase('done'); } }, 28); }, 1800); }
    }, 45);
    return () => clearInterval(ti);
  }, [tab]);

  /* ChatGPT auto-play */
  useEffect(() => {
    if (tab !== 'chatgpt') { setGptText(''); setGptPhase('idle'); return; }
    const prompt = 'When does my apartment lease end?';
    const answer = 'From your email thread saved in Smriti (landlord@apartment.com, 9 Mar):\n\nThe landlord accepted the 11-month term. Rent: ₹31,500/month. The lease runs through February next year.';
    let i = 0; setGptPhase('typing');
    const ti = setInterval(() => {
      i++;
      setGptText(prompt.slice(0, i));
      if (i >= prompt.length) { clearInterval(ti); setGptPhase('tool'); setTimeout(() => { setGptPhase('answering'); let j = 0; const ai = setInterval(() => { j += 2; setGptText(answer.slice(0, j)); if (j >= answer.length) { clearInterval(ai); setGptPhase('done'); } }, 32); }, 1600); }
    }, 50);
    return () => clearInterval(ti);
  }, [tab]);

  const tabs = [
    { id: 'gmail' as Tab, label: 'Gmail', icon: <Mail size={14} /> },
    { id: 'x' as Tab, label: 'Twitter', icon: <XIcon size={14} /> },
    { id: 'claude' as Tab, label: 'Claude', icon: <Cpu size={14} /> },
    { id: 'chatgpt' as Tab, label: 'ChatGPT', icon: <MessageSquare size={14} /> },
  ];

  const sectionTexts: Record<Tab, { headline: string; paragraphs: string[] }> = {
    gmail: {
      headline: 'Your emails become context your AI can use.',
      paragraphs: [
        'Most people never revisit their inbox after reading. Smriti changes that. When you click "Remember this" on an email, Smriti indexes the content locally and makes it queryable by any AI assistant you use.',
        'No cloud sync. No third-party access. Just your emails, stored on your machine, ready whenever you need them.',
      ],
    },
    x: {
      headline: 'Bookmarks that actually work with your workflow.',
      paragraphs: [
        'Twitter is full of useful information that disappears into the feed. With the Smriti extension, you can bookmark anything with one click and it gets indexed alongside your other memories.',
        'Later, when you ask Claude or ChatGPT a question, Smriti can surface those saved posts as context — automatically.',
      ],
    },
    claude: {
      headline: 'Claude remembers what you told it yesterday.',
      paragraphs: [
        'Claude is incredibly capable but has no memory between sessions. Smriti fixes that by acting as an external memory layer — Claude queries your local database and gets back relevant context from your actual life.',
        'The integration works over the standard Model Context Protocol, so it\'s secure, fast, and doesn\'t require any data to leave your machine.',
      ],
    },
    chatgpt: {
      headline: 'ChatGPT with your personal context.',
      paragraphs: [
        'ChatGPT is great at general knowledge but terrible at knowing anything about your life. Smriti bridges that gap by providing your AI assistant with a local, private memory store.',
        'Ask about your lease, your meetings, your research — and get answers based on what you\'ve actually saved, not guesses.',
      ],
    },
  };

  return (
    <section id="features" style={{ background: '#fff', padding: '64px 0 40px' }}>
      <div className="wrap" style={{ maxWidth: '1360px' }}>
        {/* Section header */}
        <div className="kicker"><span className="kicker-dot" />INTEGRATIONS</div>
        <h2 className="serif" style={{ fontSize: 'clamp(28px, 4vw, 44px)', maxWidth: 560, lineHeight: 1.1, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 400, letterSpacing: '-.03em', color: '#1a1a1a' }}>
          Works everywhere<br />you already are.
        </h2>
        <p style={{ fontSize: 15, color: '#52525b', marginTop: 14, lineHeight: 1.65, maxWidth: 520 }}>
          Smriti runs locally, hooks into Gmail, X, Claude, and ChatGPT — capturing memories contextually and feeding them to any AI you use.
        </p>

        {/* Tab row */}
        <div style={{ display: 'flex', gap: 8, margin: '40px 0 64px', flexWrap: 'wrap' }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '8px 18px',
              borderRadius: 99, border: '1.5px solid', cursor: 'pointer', fontWeight: 400, fontSize: 13,
              fontFamily: 'Inter, sans-serif',
              background: tab === t.id ? '#0a0a0a' : 'transparent',
              color: tab === t.id ? '#fff' : '#52525b',
              borderColor: tab === t.id ? '#0a0a0a' : '#e4e4e7',
              transition: 'all 0.18s ease'
            }}>
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Split layout: text left, visual right */}
        {tabs.map(tabItem => {
          const isActive = tab === tabItem.id;
          const text = sectionTexts[tabItem.id];
          return (
            <div key={tabItem.id} className="demo-split" style={{
              display: isActive ? 'grid' : 'none',
              gridTemplateColumns: '1fr 1.2fr',
              gap: '80px',
              alignItems: 'start',
              marginBottom: 24,
            }}>
              {/* Left: text */}
              <div>
                <h3 style={{ fontSize: 'clamp(22px, 3vw, 32px)', fontWeight: 400, lineHeight: 1.15, color: '#1a1a1a', marginBottom: 20, letterSpacing: '-.03em', fontFamily: 'Inter, system-ui, sans-serif' }}>
                  {text.headline}
                </h3>
                <p style={{ fontSize: 15, color: '#52525b', lineHeight: 1.7, marginBottom: 16 }}>
                  {text.paragraphs[0]}
                </p>
                <p style={{ fontSize: 15, color: '#52525b', lineHeight: 1.7 }}>
                  {text.paragraphs[1]}
                </p>
              </div>

              {/* Right: visual — horizontal rectangle window */}
              <div className="demo-visual" style={{
                borderRadius: 24,
                overflow: 'hidden',
                boxShadow: '0 20px 60px rgba(0,0,0,0.08)',
                position: 'relative',
                background: '#108fe3',
                height: 540,
              }}>
                {/* Background wallpaper */}
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'url(\'/background_img_pixlet.png\') 54% 53% / cover no-repeat',
                  opacity: 0.9,
                }} />

                {/* App window — horizontal rectangle */}
                <div style={{
                  position: 'relative', zIndex: 2,
                  width: '88%',
                  margin: '40px auto 0',
                  aspectRatio: '1.6/1',
                  borderRadius: 16,
                  overflow: 'hidden',
                  boxShadow: '0 8px 32px rgba(8, 8, 8, 0.36)',
                }}>
                  {/* ─── Gmail ─── */}
                  {tabItem.id === 'gmail' && (
                    <div style={{
                      height: '100%',
                      background: '#f4f7fa',
                      display: 'flex',
                      flexDirection: 'column',
                    }}>
                      {/* Gmail header */}
                      <div style={{
                        background: '#fff',
                        borderBottom: '1px solid #e0e0e0',
                        padding: '10px 20px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                      }}>
                        <img src="/logos/google-gmail-ios-app-logo_svgstack_com_71551787993681.svg" alt="Gmail" style={{ width: 24, height: 24 }} />
                        <span style={{ fontSize: 15, fontWeight: 500, color: '#1a1a1a' }}>Inbox</span>
                      </div>
                      {/* Email content */}
                      <div style={{ flex: 1, padding: 16, overflow: 'hidden', position: 'relative' }}>
                        <div style={{ background: '#fff', borderRadius: 12, padding: 16, border: '1px solid #e0e0e0' }}>
                          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 12 }}>
                            <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#e8f0fe', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <span style={{ fontSize: 13, fontWeight: 600, color: '#1967d2' }}>S</span>
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 13, color: '#1a1a1a' }}>Re: lease renewal — revised terms</div>
                              <div style={{ fontSize: 10, color: '#52525b', marginTop: 1 }}>From: landlord@apartment.com · 9 Mar</div>
                            </div>
                          </div>
                          <div style={{ fontSize: 12, color: '#27272a', lineHeight: 1.6 }}>
                            <p>Hi Prathamesh,</p>
                            <p style={{ marginTop: 8 }}>I talked to the owner and we have agreed to the <strong>11-month term</strong> instead of 12 months. The new monthly rent will be <strong>₹31,500</strong> from next month.</p>
                            <p style={{ marginTop: 8 }}>Please reply to confirm so we can draft the agreement.</p>
                          </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                          <button disabled={gmailPhase !== 'idle'} style={{
                            display: 'flex', alignItems: 'center', gap: 10, padding: '12px 28px',
                            background: '#1a1a1a',
                            color: '#fff', border: 'none', borderRadius: 99, cursor: 'pointer',
                            fontSize: 15, fontWeight: 600, fontFamily: 'Inter, sans-serif',
                            transition: 'all 0.25s ease',
                          }}>
                            {gmailPhase === 'idle' && (<><img src="/assets/blue_logo_png.png" alt="" style={{ width: 24, height: 24, borderRadius: 6 }} />Remember this</>)}
                            {gmailPhase === 'moving' && (<><img src="/assets/blue_logo_png.png" alt="" style={{ width: 24, height: 24, borderRadius: 6 }} />Remember this</>)}
                            {gmailPhase === 'clicking' && (<><img src="/assets/blue_logo_png.png" alt="" style={{ width: 24, height: 24, borderRadius: 6 }} />Remember this</>)}
                            {gmailPhase === 'saving' && (<><Loader2 size={18} className="spin" />Saving…</>)}
                            {gmailPhase === 'done' && (<><img src="/assets/blue_logo_png.png" alt="" style={{ width: 24, height: 24, borderRadius: 6 }} />Saved to Smriti</>)}
                          </button>
                        </div>
                        {gmailPhase === 'done' && <SmritiInline text="Saved to Smriti" />}
                        {/* Auto cursor */}
                        {gmailPhase === 'moving' && (
                          <Cursor top="58%" left="80%" />
                        )}
                        {gmailPhase === 'clicking' && (
                          <div style={{ position: 'absolute', top: '58%', left: '80%', transform: 'translate(0, -2px)', zIndex: 20, pointerEvents: 'none', animation: 'cursorClick 0.3s ease-out forwards' }}>
                            <svg width="18" height="20" viewBox="0 0 18 20" fill="none" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))' }}>
                              <path d="M1 1L1 17L5 13L8 19L11 18L8 12L14 12L1 1Z" fill="#fff" stroke="#0a0a0a" strokeWidth="1.5" />
                            </svg>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ─── X / Twitter ─── */}
                  {tabItem.id === 'x' && (
                    <div style={{
                      height: '100%',
                      background: 'transparent',
                      display: 'flex',
                      flexDirection: 'column',
                    }}>
                      <div style={{ flex: 1, padding: 16, overflow: 'hidden', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <div style={{ borderRadius: 20, padding: 20, background: 'rgb(11, 10, 10)', backdropFilter: 'blur(24px) saturate(160%)', border: '1px solid rgba(11, 11, 11, 0.35)', boxShadow: '0 8px 32px rgba(0,0,0,0.08)' }}>
                          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
                            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgb(119, 119, 123)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fcfafa', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>S</div>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: 14, color: '#f7f2f2' }}>SQLite Official <span style={{ fontWeight: 400, color: '#8a8a8d', fontSize: 13 }}>@SQLiteOfficial · 2h</span></div>
                            </div>
                          </div>
                          <p style={{ fontSize: 14, color: '#fef8f8', lineHeight: 1.55 }}>
                            PSA: Debugging WAL lock contention? Check your FTS5 triggers. Use <code style={{ background: 'rgba(0,0,0,0.08)', padding: '1px 6px', borderRadius: 6, fontSize: 13, color: '#fcfafa' }}>busy_timeout</code> and a single-writer queue to prevent deadlocks.
                          </p>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(0,0,0,0.1)', color: '#f3f3f9' }}>
                            <span style={{ fontSize: 12 }}>💬 24</span>
                            <span style={{ fontSize: 12 }}>🔁 112</span>
                            <span style={{ fontSize: 12 }}>❤️ 892</span>
                            <button disabled={xPhase !== 'idle'} style={{
                              display: 'flex', alignItems: 'center', gap: 5, background: 'none', border: 'none', cursor: 'pointer',
                              fontSize: 13, fontWeight: xPhase === 'done' ? 700 : 500,
                              color: xPhase === 'done' ? '#fdfafa' : '#52525b',
                              fontFamily: 'Inter, sans-serif', transition: 'all 0.2s'
                            }}>
                              <Bookmark size={14} fill={xPhase === 'done' ? '#e7e9ea' : 'none'} color={xPhase === 'done' ? '#e7e9ea' : '#71717a'} />
                              {xPhase === 'idle' || xPhase === 'moving' || xPhase === 'clicking' ? 'Save' : xPhase === 'saving' ? 'Saving…' : 'Saved'}
                            </button>
                          </div>
                        </div>
                        {xPhase === 'done' && (
                          <div style={{
                            position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
                            display: 'inline-flex', alignItems: 'center', gap: 8,
                            background: '#0a0a0a', color: '#fff', borderRadius: 99,
                            padding: '8px 18px', fontSize: 13, fontWeight: 600,
                            boxShadow: '0 4px 14px rgba(0,0,0,0.18)',
                            animation: 'smritiPop 0.35s ease-out'
                          }}>
                            <img src="/assets/blue_logo_png.png" alt="" style={{ width: 20, height: 20, borderRadius: 5 }} />
                            Bookmark added in Smriti
                          </div>
                        )}
                        {/* Auto cursor */}
                        {xPhase === 'moving' && (
                          <Cursor top="58%" left="72%" />
                        )}
                        {xPhase === 'clicking' && (
                          <div style={{ position: 'absolute', top: '58%', left: '72%', zIndex: 20, pointerEvents: 'none', animation: 'cursorClick 0.3s ease-out forwards' }}>
                            <svg width="20" height="24" viewBox="0 0 20 24" fill="none" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))' }}>
                              <path d="M1 1L1 19L5 15L9 23L12 21L8 13L14 13L1 1Z" fill="#fff" stroke="#0a0a0a" strokeWidth="1.5" />
                            </svg>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ─── Claude ─── */}
                  {tabItem.id === 'claude' && (
                    <div style={{
                      height: '100%',
                      background: '#fff',
                      display: 'flex',
                      flexDirection: 'column',
                    }}>
                      {/* Claude header */}
                      <div style={{
                        background: '#f7f7f8',
                        borderBottom: '1px solid #e8e8e8',
                        padding: '8px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                      }}>
                        <img src="/logos/claude-app-logo_svgstack_com_36991787993474.svg" alt="Claude" style={{ width: 22, height: 22 }} />
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#1a1a1a' }}>Claude 3.5 Sonnet</span>
                        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, background: '#e8f0fe', borderRadius: 99, padding: '2px 8px' }}>
                          <img src="/assets/blue_logo_png.png" alt="" style={{ width: 10, height: 10, borderRadius: 2 }} />
                          <span style={{ fontSize: 9, fontWeight: 650, color: '#1967d2' }}>Smriti MCP</span>
                          <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#22c55e' }} />
                        </div>
                      </div>
                      {/* Chat area */}
                      <div style={{ flex: 1, padding: 14, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <div style={{ background: '#e8f0fe', padding: '8px 14px', borderRadius: '12px 12px 4px 12px', fontSize: 12, maxWidth: '75%', color: '#1a1a1a' }}>
                            {claudePhase === 'typing'
                              ? <>{claudeText}<span style={{ borderRight: '2px solid #1967d2', animation: 'blink 0.8s infinite' }}>&nbsp;</span></>
                              : 'How do I fix WAL lock contention in SQLite?'}
                          </div>
                        </div>
                        {(claudePhase === 'tool' || claudePhase === 'answering' || claudePhase === 'done') && (
                          <div style={{ background: '#f7f7f8', border: '1px solid #e8e8e8', borderRadius: 8, padding: '8px 12px', animation: 'fadeUp 0.3s ease-out' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Loader2 size={10} className={claudePhase === 'tool' ? 'spin' : ''} color="#52525b" />
                              <span style={{ fontSize: 10, fontFamily: 'IBM Plex Mono, monospace', color: '#52525b', fontWeight: 500 }}>memory_facts("sqlite WAL")</span>
                              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <img src="/assets/blue_logo_png.png" alt="" style={{ width: 10, height: 10, borderRadius: 2 }} />
                                <span style={{ fontSize: 9, fontWeight: 650, color: '#1a1a1a' }}>Smriti</span>
                              </div>
                            </div>
                          </div>
                        )}
                        {(claudePhase === 'answering' || claudePhase === 'done') && (
                          <div style={{ display: 'flex', gap: 8, animation: 'fadeUp 0.3s ease-out' }}>
                            <img src="/logos/claude-app-logo_svgstack_com_36991787993474.svg" alt="Claude" style={{ width: 20, height: 20, flexShrink: 0, marginTop: 1 }} />
                            <div style={{ fontSize: 12, color: '#1a1a1a', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                              {claudePhase === 'answering'
                                ? <>{claudeText}<span style={{ borderRight: '2px solid #1a1a1a', animation: 'blink 0.8s infinite' }}>&nbsp;</span></>
                                : claudeText}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ─── ChatGPT ─── */}
                  {tabItem.id === 'chatgpt' && (
                    <div style={{
                      height: '100%',
                      background: '#212121',
                      display: 'flex',
                      flexDirection: 'column',
                    }}>
                      {/* ChatGPT header */}
                      <div style={{
                        background: '#2f2f2f',
                        borderBottom: '1px solid #383838',
                        padding: '8px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                      }}>
                        <img src="/logos/chat_gpt.svg" alt="ChatGPT" style={{ width: 22, height: 22 }} />
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>ChatGPT Plus</span>
                        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(255,255,255,0.1)', borderRadius: 99, padding: '2px 8px' }}>
                          <img src="/assets/blue_logo_png.png" alt="" style={{ width: 10, height: 10, borderRadius: 2 }} />
                          <span style={{ fontSize: 9, fontWeight: 650, color: '#fff' }}>Smriti</span>
                          <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#22c55e' }} />
                        </div>
                      </div>
                      {/* Chat area */}
                      <div style={{ flex: 1, padding: 14, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <div style={{ background: '#3c3c3c', padding: '8px 14px', borderRadius: '12px 12px 4px 12px', fontSize: 12, maxWidth: '75%', color: '#fff' }}>
                            {gptPhase === 'typing'
                              ? <>{gptText}<span style={{ borderRight: '2px solid #fff', animation: 'blink 0.8s infinite' }}>&nbsp;</span></>
                              : 'When does my apartment lease end?'}
                          </div>
                        </div>
                        {(gptPhase === 'tool' || gptPhase === 'answering' || gptPhase === 'done') && (
                          <div style={{ background: '#2a2a2a', border: '1px solid #383838', borderRadius: 8, padding: '8px 12px', animation: 'fadeUp 0.3s ease-out' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Loader2 size={10} className={gptPhase === 'tool' ? 'spin' : ''} color="#a0a0a0" />
                              <span style={{ fontSize: 10, fontFamily: 'IBM Plex Mono, monospace', color: '#a0a0a0', fontWeight: 500 }}>memory_search("lease")</span>
                              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <img src="/assets/blue_logo_png.png" alt="" style={{ width: 10, height: 10, borderRadius: 2 }} />
                                <span style={{ fontSize: 9, fontWeight: 650, color: '#fff' }}>Smriti</span>
                              </div>
                            </div>
                          </div>
                        )}
                        {(gptPhase === 'answering' || gptPhase === 'done') && (
                          <div style={{ display: 'flex', gap: 8, animation: 'fadeUp 0.3s ease-out' }}>
                            <img src="/logos/chat_gpt.svg" alt="ChatGPT" style={{ width: 20, height: 20, flexShrink: 0, marginTop: 1 }} />
                            <div style={{ fontSize: 12, color: '#e7e9ea', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                              {gptPhase === 'answering'
                                ? <>{gptText}<span style={{ borderRight: '2px solid #e7e9ea', animation: 'blink 0.8s infinite' }}>&nbsp;</span></>
                                : gptText}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Dock/Taskbar at bottom */}
                <div style={{
                  position: 'absolute', bottom: 20, left: '50%', transform: 'translateX(-50%)',
                  display: 'flex', alignItems: 'center', gap: 16,
                  padding: '12px 22px',
                  background: 'rgba(255,255,255,0.18)',
                  backdropFilter: 'blur(28px) saturate(180%)',
                  border: '1px solid rgba(255,255,255,0.3)',
                  borderRadius: 999,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
                  zIndex: 10,
                }}>
                  <img src="/assets/blue_logo_png.png" alt="Smriti" style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'contain', transition: 'transform 0.4s cubic-bezier(0.25,0.46,0.45,0.94)', cursor: 'pointer' }}
                    onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-8px) scale(1.2)')}
                    onMouseLeave={e => (e.currentTarget.style.transform = 'none')}
                  />
                  <span style={{ width: 1, height: 34, background: 'rgba(255,255,255,0.25)' }} />
                  {logoFiles.filter(app => dockKeys.has(app[1])).map(([name, key, src]) => (
                    <img key={key} src={src} alt={name} style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'contain', transition: 'transform 0.4s cubic-bezier(0.25,0.46,0.45,0.94)', cursor: 'pointer' }}
                      onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-8px) scale(1.2)')}
                      onMouseLeave={e => (e.currentTarget.style.transform = 'none')}
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        })}

        <style>{`
          @keyframes fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
          @media (max-width: 900px) {
            .demo-split { grid-template-columns: 1fr !important; gap: 36px !important; }
            .demo-visual { height: 420px !important; }
          }
          @keyframes smritiFade { from { opacity: 0; transform: translateX(-50%) translateY(6px); } to { opacity: 1; transform: translateX(-50%) translateY(0); } }
          @keyframes smritiPop { from { opacity: 0; transform: translateX(-50%) translateY(12px); } to { opacity: 1; transform: translateX(-50%) translateY(0); } }
          @keyframes cursorMove { from { opacity: 0; } 0.05% { opacity: 1; } to { opacity: 1; } }
          @keyframes cursorClick { 0% { transform: scale(1); } 40% { transform: scale(0.85); } 100% { transform: scale(1); } }
        `}</style>
      </div>
    </section>
  );
};
