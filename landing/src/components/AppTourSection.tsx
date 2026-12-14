import { useState, useEffect } from 'react';

const SLIDES = [
  {
    id: 'home', label: 'Home', img: '/Desktop_App/Home.png', imgDark: '/Desktop_App/Home-dark.png',
    title: 'Your memory at a glance',
    body: 'Totals, connected sources and system health on one calm overview. Green means Smriti is capturing.',
  },
  {
    id: 'timeline', label: 'Timeline', img: '/Desktop_App/Timeline.png', imgDark: '/Desktop_App/Timeline-dark.png',
    title: 'Every memory, in order',
    body: 'Filter by source — ChatGPT, X, Gmail, OpenCode — and scroll the chronological feed of everything saved.',
  },
  {
    id: 'graph', label: 'Graph', img: '/Desktop_App/Graph.png', imgDark: '/Desktop_App/graph-dark.png',
    title: 'See how ideas connect',
    body: 'People, projects and facts link up automatically. Follow an edge to travel between related memories.',
  },
  {
    id: 'connections', label: 'Connections', img: '/Desktop_App/Connection.png', imgDark: '/Desktop_App/connection-dark.png',
    title: 'Every agent, one switchboard',
    body: 'Claude, Cursor, VS Code, OpenCode, Codex and more — live status at a glance, MCP wired in one click.',
  },
  {
    id: 'apikey', label: 'API Key', img: '/Desktop_App/Settings.png', imgDark: '/Desktop_App/Settings-dark.png',
    title: 'Your keys stay home',
    body: 'Summaries and entity extraction run on a free-tier Groq key that never leaves your machine.',
  },
  {
    id: 'embedding', label: 'Embedding', img: '/Desktop_App/Settings_Embedding-provider.png', imgDark: '/Desktop_App/setting-embedding-provider-dark.png',
    title: 'Search that understands meaning',
    body: 'Pick Gemini, Cohere, Ollama or a local model, validate inline — then backfill older memories.',
  },
];

const isDarkTheme = () => document.documentElement.getAttribute('data-theme') === 'dark';

export const AppTourSection = () => {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dark, setDark] = useState(isDarkTheme);

  /* Follow the site theme (Navbar toggle) — tour images only */
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(isDarkTheme()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    SLIDES.forEach((s) => { const im = new Image(); im.src = s.imgDark; });
    return () => obs.disconnect();
  }, []);

  /* Auto-rotate; timer resets on manual select */
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setActive(a => (a + 1) % SLIDES.length), 5000);
    return () => clearTimeout(t);
  }, [active, paused]);

  const slide = SLIDES[active];

  return (
    <section id="tour" className="rv" style={{ background: '#fff', padding: '40px 0 96px' }}>
      <div className="wrap" style={{ maxWidth: 1360 }}>
        <div className="kicker"><span className="kicker-dot" />HOW IT WORKS</div>
        <h2 className="serif" style={{ fontSize: 'clamp(28px, 4vw, 44px)', maxWidth: 600, lineHeight: 1.1, fontWeight: 400, letterSpacing: '-.03em', color: '#1a1a1a' }}>
          A tour of your<br />second brain.
        </h2>
        <p style={{ fontSize: 15, color: '#52525b', marginTop: 14, lineHeight: 1.65, maxWidth: 520 }}>
          Six screens, one local app. Hover to pause and look around.
        </p>

        <div
          style={{ display: 'grid', gridTemplateColumns: '1.2fr .8fr', gap: 64, alignItems: 'center', marginTop: 48 }}
          className="tour-grid"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          {/* Left: wallpaper panel with curved border */}
          <div className="tour-panel" style={{
            position: 'relative',
            borderRadius: 28,
            overflow: 'hidden',
            background: `${dark ? "url('/dark-home-bg.png')" : "url('/light-home-bg.png')"} 50% 60% / cover no-repeat`,
            boxShadow: '0 24px 70px rgba(0,0,0,.12)',
            padding: '40px 40px 26px',
          }}>
            {/* Screenshot window */}
            <div style={{
              position: 'relative',
              borderRadius: 18,
              overflow: 'hidden',
              background: '#fff',
              boxShadow: '0 12px 40px rgba(8,8,8,.28)',
              aspectRatio: '16/10',
            }}>
              {SLIDES.map((s, i) => (
                <img
                  key={s.id}
                  src={dark ? s.imgDark : s.img}
                  alt={`Smriti app — ${s.label}`}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: 'top left',
                    opacity: i === active ? 1 : 0,
                    transform: i === active ? 'none' : 'translateX(26px)',
                    transition: 'opacity .55s ease, transform .55s cubic-bezier(.16,1,.3,1)',
                    pointerEvents: i === active ? 'auto' : 'none',
                  }}
                />
              ))}
            </div>

            {/* Dots on the wallpaper, below the screenshots */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18 }}>
              {SLIDES.map((s, i) => (
                <button
                  key={s.id}
                  onClick={() => setActive(i)}
                  aria-label={s.label}
                  title={s.label}
                  style={{
                    height: 8,
                    width: i === active ? 26 : 8,
                    borderRadius: 99,
                    border: 'none',
                    cursor: 'pointer',
                    background: i === active ? '#fff' : 'rgba(255,255,255,.55)',
                    boxShadow: '0 1px 6px rgba(0,0,0,.25)',
                    transition: 'all .35s cubic-bezier(.16,1,.3,1)',
                    padding: 0,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Right: short detail for the visible screen */}
          <div key={slide.id} style={{ animation: 'fadeUp .45s ease-out' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span className="mono" style={{ fontSize: 12, color: '#a1a1aa' }}>
                {String(active + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
              </span>
              <span style={{ flex: 1, height: 1, background: '#e4e4e7' }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: '#0a0a0a', background: '#f4f4f5', border: '1px solid #e4e4e7', padding: '4px 12px', borderRadius: 99 }}>{slide.label}</span>
            </div>
            <h3 style={{ fontSize: 'clamp(22px, 2.6vw, 30px)', fontWeight: 400, letterSpacing: '-.03em', lineHeight: 1.15, color: '#1a1a1a', marginBottom: 14 }}>
              {slide.title}
            </h3>
            <p style={{ fontSize: 15, color: '#52525b', lineHeight: 1.7, maxWidth: 400 }}>
              {slide.body}
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 22 }}>
              <button onClick={() => setActive((active + SLIDES.length - 1) % SLIDES.length)} style={{ width: 40, height: 40, borderRadius: '50%', border: '1.5px solid #e4e4e7', background: '#fff', cursor: 'pointer', fontSize: 16, color: '#3f3f46', transition: 'all .15s' }} aria-label="Previous screen">←</button>
              <button onClick={() => setActive((active + 1) % SLIDES.length)} style={{ width: 40, height: 40, borderRadius: '50%', border: 'none', background: '#0a0a0a', cursor: 'pointer', fontSize: 16, color: '#fff', transition: 'all .15s' }} aria-label="Next screen">→</button>
            </div>
          </div>
        </div>

        <style>{`
          @media (max-width: 960px) {
            .tour-grid { grid-template-columns: 1fr !important; gap: 32px !important; }
            .tour-panel { padding: 20px 20px 16px !important; border-radius: 20px !important; }
          }
        `}</style>
      </div>
    </section>
  );
};
