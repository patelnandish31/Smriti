import { Download } from 'lucide-react';

export const CTASection = ({ onDownload }: { onDownload: () => void }) => (
  <section id="download" style={{ background: '#0a0a0a', padding: '96px 0' }}>
    <div className="wrap cta-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 80, alignItems: 'center' }}>
      {/* Left: text */}
      <div>
        <h2 className="serif rv" style={{ fontSize: 'clamp(32px, 5vw, 56px)', color: '#fff', lineHeight: 1.05, marginBottom: 20 }}>
          Your AI finally<br />knows you.
        </h2>
        <p className="rv" style={{ fontSize: 16, color: 'rgba(255,255,255,0.55)', lineHeight: 1.65 }}>
          Download Smriti and connect your local memory to every AI tool you use.
        </p>
      </div>

      {/* Right: CTA buttons */}
      <div className="rv" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <button onClick={onDownload} className="btn btn-lg" style={{ background: '#fff', color: '#0a0a0a', borderRadius: 12, gap: 10, justifyContent: 'center', cursor: 'pointer' }}>
          <Download size={18} />
          Download for Windows
        </button>
      </div>
    </div>

    <style>{`
      @media (max-width: 820px) {
        .cta-grid { grid-template-columns: 1fr !important; gap: 36px !important; }
      }
    `}</style>
  </section>
);
