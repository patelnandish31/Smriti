import { useState } from 'react';

const EMAIL = 'prathamrajput709@gmail.com';

const linkStyle: React.CSSProperties = {
  fontSize: 13, color: 'rgba(255,255,255,0.45)', textDecoration: 'none',
  transition: 'color 0.15s', background: 'none', border: 'none',
  cursor: 'pointer', fontFamily: 'inherit', padding: 0,
};

export const Footer = () => {
  const [copied, setCopied] = useState(false);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
    } catch {
      /* clipboard API unavailable (non-secure context) — fall back */
      const ta = document.createElement('textarea');
      ta.value = EMAIL;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const hover = (c: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => (e.currentTarget.style.color = c),
    onMouseLeave: (e: React.MouseEvent<HTMLElement>) => (e.currentTarget.style.color = 'rgba(255,255,255,0.45)'),
  });

  return (
  <footer style={{ background: '#0a0a0a', borderTop: '1px solid rgba(255,255,255,0.06)', padding: '40px 0 28px' }}>
    <div className="wrap" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <img src="/assets/blue_logo_png.png" alt="Smriti" style={{ width: 26, height: 26, borderRadius: 7 }} />
        <span style={{ fontFamily: 'Instrument Serif, Georgia, serif', fontSize: 16, color: '#fff', fontWeight: 400 }}>Smriti</span>
      </div>

      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
        <a href="#" style={linkStyle} {...hover('#fff')}>Privacy</a>
        <a href="https://x.com/smritimem" target="_blank" rel="noreferrer" style={linkStyle} {...hover('#fff')}>Twitter</a>
        <button
          onClick={copyEmail}
          title={EMAIL}
          style={{ ...linkStyle, color: copied ? '#4ade80' : 'rgba(255,255,255,0.45)' }}
          onMouseEnter={e => (e.currentTarget.style.color = copied ? '#4ade80' : '#fff')}
          onMouseLeave={e => (e.currentTarget.style.color = copied ? '#4ade80' : 'rgba(255,255,255,0.45)')}
        >{copied ? 'Email copied!' : `Contact · ${EMAIL}`}</button>
      </div>

      <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.3)' }}>
        © {new Date().getFullYear()} Smriti. All rights reserved.
      </p>
    </div>
  </footer>
  );
};
