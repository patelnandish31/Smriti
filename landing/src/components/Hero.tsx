import { ArrowRight, Download } from 'lucide-react';

export const Hero = ({ onDownload }: { onDownload: () => void }) => (
  <section className="hero hero--reference" aria-labelledby="hero-title">
    <div className="hero__image" aria-hidden="true" />
    <div className="hero__veil" aria-hidden="true" />

    <div className="hero__center">


      <h1 id="hero-title">
        Your second brain <span className="hero__accent">for every AI.</span>
      </h1>

      <p className="hero__tagline">
        Smriti quietly captures your context, connects what matters,
        and gives it to your AI when it needs it.
      </p>
      <br />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px', marginTop: '28px' }}>
        <button onClick={onDownload} className="hero__download-btn" style={{ border: 'none', cursor: 'pointer', font: 'inherit' }}>
          <Download size={18} />
          <span>Download for Windows</span>
        </button>
      </div>
    </div>

    <aside className="download-card" aria-label="Download Smriti for Windows">
      <div className="download-card__glow" aria-hidden="true" />
      <h2 style={{ color: '#ffffff', textShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>Download for<br />Windows</h2>
      <p style={{ color: 'rgba(255,255,255,0.95)' }}>Keep your important context private, searchable, and ready for every AI conversation.</p>
      <a href="#download" onClick={(e) => { e.preventDefault(); onDownload(); }} style={{ color: '#ffffff', fontWeight: 700 }}>Download <ArrowRight size={15} /></a>
    </aside>

    <p className="hero__quote">The context your AI needs,<br />always on your device.</p>
  </section >
);
