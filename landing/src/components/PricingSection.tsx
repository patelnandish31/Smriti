import { Check, ArrowRight } from 'lucide-react';

const plans = [
  {
    id: 'free',
    name: 'Starter',
    price: '₹0',
    period: 'forever',
    desc: 'For individuals who want to explore Smriti.',
    cta: 'Download free',
    comingSoon: false,
    features: [
      'Local SQLite memory store',
      'Gmail context capture',
      'Chrome extension',
      'Up to 10,000 memories',
    ],
    muted: ['Team workspace', 'Priority support'],
    highlight: false,
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '₹199',
    period: 'per month',
    desc: 'For power users who live in AI-assisted workflows.',
    cta: 'Coming soon',
    comingSoon: true,
    features: [
      'Unlimited memories',
      'Gmail + X bookmark capture',
      'Claude & ChatGPT MCP integration',
      'Temporal knowledge graph',
      'API access',
    ],
    muted: ['Team workspace'],
    highlight: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: 'Custom',
    period: '',
    desc: 'For organizations that need shared context across members.',
    cta: 'Coming soon',
    comingSoon: true,
    features: [
      'Everything in Pro',
      'Shared team memory graph',
      'SSO & LDAP',
      'SLA & dedicated support',
      'Deployment on your infra',
    ],
    muted: [],
    highlight: false,
  },
];

export const PricingSection = ({ onDownload }: { onDownload: () => void }) => {
  return (
    <section id="pricing" style={{ background: '#fff', borderTop: '1px solid #e4e4e7', padding: '96px 0' }}>
      <div className="wrap">
        {/* Section header */}
        <div className="kicker rv"><span className="kicker-dot" />PRICING</div>
        <h2 className="serif rv" style={{ fontSize: 'clamp(28px, 4vw, 44px)', marginBottom: 12, lineHeight: 1.1, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 400, letterSpacing: '-.03em', color: '#1a1a1a' }}>
          Simple, honest pricing.
        </h2>
        <p className="rv" style={{ fontSize: 15, color: '#52525b', marginBottom: 52, lineHeight: 1.65, maxWidth: 520 }}>
          No hidden fees. No data leaving your machine.
        </p>

        {/* Three-column layout */}
        <div className="rv" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
          {plans.map(plan => (
            <div key={plan.id} style={{
              background: plan.highlight ? '#0a0a0a' : '#fff',
              color: plan.highlight ? '#fff' : '#0a0a0a',
              border: `1px solid ${plan.highlight ? '#0a0a0a' : '#e4e4e7'}`,
              borderRadius: 20, padding: '32px 28px',
              display: 'flex', flexDirection: 'column', gap: 0,
              position: 'relative', overflow: 'hidden',
              transition: 'box-shadow 0.2s ease',
            }}>
              {(plan.highlight || plan.comingSoon) && (
                <div style={{
                  position: 'absolute', top: 18, right: 18,
                  background: plan.highlight ? 'rgba(255,255,255,0.12)' : '#f4f4f5',
                  color: plan.highlight ? '#fff' : '#71717a',
                  borderRadius: 99,
                  fontSize: 11, fontWeight: 650, padding: '3px 10px', letterSpacing: '0.06em'
                }}>{plan.comingSoon ? 'COMING SOON' : 'POPULAR'}</div>
              )}

              <div style={{ fontSize: 12, fontWeight: 650, letterSpacing: '0.1em', textTransform: 'uppercase', opacity: 0.6, marginBottom: 8 }}>{plan.name}</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, marginBottom: 6 }}>
                <span style={{ fontFamily: 'Instrument Serif, Georgia, serif', fontSize: 42, lineHeight: 1 }}>{plan.price}</span>
                {plan.period && <span style={{ fontSize: 13, opacity: 0.55, marginBottom: 6 }}>{plan.period}</span>}
              </div>
              <p style={{ fontSize: 13, opacity: 0.6, lineHeight: 1.55, marginBottom: 28 }}>{plan.desc}</p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 32 }}>
                {plan.features.map(f => (
                  <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 18, height: 18, borderRadius: '50%', background: plan.highlight ? 'rgba(255,255,255,0.15)' : '#f4f4f5', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Check size={11} />
                    </div>
                    <span style={{ fontSize: 13, lineHeight: 1.5 }}>{f}</span>
                  </div>
                ))}
                {plan.muted.map(f => (
                  <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 10, opacity: 0.3 }}>
                    <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'rgba(128,128,128,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <span style={{ fontSize: 10 }}>—</span>
                    </div>
                    <span style={{ fontSize: 13 }}>{f}</span>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 'auto' }}>
                {plan.comingSoon ? (
                  <span style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    background: plan.highlight ? 'rgba(255,255,255,0.12)' : '#f4f4f5',
                    color: plan.highlight ? 'rgba(255,255,255,0.6)' : '#a1a1aa',
                    borderRadius: 10, padding: '12px 20px',
                    fontWeight: 650, fontSize: 14, fontFamily: 'Inter, sans-serif',
                    cursor: 'not-allowed',
                  }}>
                    {plan.cta}
                  </span>
                ) : (
                <button type="button" onClick={onDownload} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  background: plan.highlight ? '#fff' : '#0a0a0a',
                  color: plan.highlight ? '#0a0a0a' : '#fff',
                  border: 'none', borderRadius: 10, padding: '12px 20px',
                  fontWeight: 650, fontSize: 14, fontFamily: 'Inter, sans-serif',
                  width: '100%', cursor: 'pointer', textDecoration: 'none', transition: 'opacity 0.15s'
                }}
                onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
                onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
                >
                  {plan.cta}
                  <ArrowRight size={15} />
                </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <style>{`@media(max-width:768px){div[style*="repeat(3, 1fr)"]{grid-template-columns:1fr!important}}`}</style>
    </section>
  );
};
