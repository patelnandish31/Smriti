import { MousePointerClick, Globe, Lock } from 'lucide-react';

const POINTS = [
  {
    icon: MousePointerClick,
    title: 'One-click save',
    body: 'Hit “Save to Memory” on any page — chats, articles, docs — and it is indexed instantly.',
  },
  {
    icon: Globe,
    title: 'Works anywhere',
    body: 'ChatGPT today, X or Gmail tomorrow. If it is in your browser, Smriti can remember it.',
  },
  {
    icon: Lock,
    title: 'Stays on your machine',
    body: 'Captures land in your local vault first. No cloud sync, no middlemen.',
  },
];

export const ExtensionSection = () => (
  <section id="extension" className="rv" style={{ background: '#fff', padding: '40px 0 96px' }}>
    <div className="wrap" style={{ maxWidth: 1360, textAlign: 'center' }}>
      <div className="kicker" style={{ justifyContent: 'center' }}><span className="kicker-dot" />BROWSER EXTENSION</div>
      <h2 className="serif" style={{ fontSize: 'clamp(28px, 4vw, 44px)', lineHeight: 1.1, fontWeight: 400, letterSpacing: '-.03em', color: '#1a1a1a' }}>
        Capture anything,<br />from anywhere.
      </h2>
      <p style={{ fontSize: 15, color: '#52525b', margin: '14px auto 0', lineHeight: 1.65, maxWidth: 560 }}>
        The Smriti popup lives in your browser. Whatever you are reading, it is one click away
        from becoming memory your AI agents can actually use.
      </p>

      {/* Wallpaper panel with the extension screenshot */}
      <div style={{
        position: 'relative',
        borderRadius: 28,
        overflow: 'hidden',
        background: "url('/light-home-bg.png') 50% 60% / cover no-repeat",
        boxShadow: '0 24px 70px rgba(0,0,0,.12)',
        padding: 'clamp(24px, 4vw, 56px)',
        marginTop: 48,
      }}>
        <img
          src="/Desktop_App/Smriti_extention_working.png"
          alt="Smriti browser extension saving a ChatGPT session to memory"
          loading="lazy"
          style={{
            display: 'block',
            width: '100%',
            maxWidth: 1020,
            margin: '0 auto',
            borderRadius: 18,
            boxShadow: '0 12px 40px rgba(8,8,8,.45)',
          }}
        />
      </div>

      {/* Three short points */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 40, textAlign: 'left' }} className="ext-points">
        {POINTS.map(p => {
          const Icon = p.icon;
          return (
            <div key={p.title} style={{ border: '1px solid #e4e4e7', borderRadius: 16, padding: 22, background: '#fff' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#0a0a0a', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                <Icon size={17} />
              </div>
              <div style={{ fontSize: 14, fontWeight: 650, color: '#1a1a1a', marginBottom: 6 }}>{p.title}</div>
              <div style={{ fontSize: 13.5, color: '#52525b', lineHeight: 1.6 }}>{p.body}</div>
            </div>
          );
        })}
      </div>

      <style>{`
        @media (max-width: 860px) {
          .ext-points { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  </section>
);
