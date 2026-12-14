import { useState } from 'react';
import { Plus, Minus } from 'lucide-react';

const faqs = [
  { q: 'Is my data stored on your servers?', a: 'No. Smriti stores everything in a local SQLite database on your machine. Nothing is sent to the cloud. We have no database of your memories.' },
  { q: 'Which AI assistants does Smriti work with?', a: 'Smriti exposes a local MCP (Model Context Protocol) server. Any MCP-compatible client — Claude Desktop, ChatGPT plugin ecosystem, Cursor, and more — can query it natively.' },
  { q: 'Does it support Windows only?', a: 'The current beta is Windows-only (Tauri). macOS and Linux are on our roadmap and will ship before the full public release.' },
  { q: 'How does the Gmail integration work?', a: 'The Chrome extension reads email content when you click "Remember this" — only emails you explicitly choose to save are indexed. We never background-scrape your inbox.' },
  { q: 'What makes this different from a traditional note-taking app?', a: 'Smriti is not a note-taking app — it\'s a programmable memory layer. Facts are stored with timestamps and source metadata, queryable by any AI in natural language using MCP tools.' },
];

export const FAQSection = () => {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faqs" style={{ background: '#fafafa', borderTop: '1px solid #e4e4e7', padding: '96px 0' }}>
      <div className="wrap faq-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 80, alignItems: 'start' }}>
        {/* Left */}
        <div className="rv">
          <div className="kicker"><span className="kicker-dot" />FAQS</div>
          <h2 className="serif" style={{ fontSize: 'clamp(28px, 3.5vw, 42px)', lineHeight: 1.1, marginTop: 8, marginBottom: 20, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 400, letterSpacing: '-.03em', color: '#1a1a1a' }}>
            Questions<br />answered.
          </h2>
          <p style={{ fontSize: 15, color: '#52525b', lineHeight: 1.65 }}>
            Something not covered here? Reach us at <a href="mailto:prathamrajput709@gmail.com" style={{ color: '#0a0a0a', fontWeight: 600 }}>prathamrajput709@gmail.com</a>
          </p>
        </div>

        {/* Right */}
        <div className="rv" style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          {faqs.map((faq, i) => (
            <div key={i} style={{ borderBottom: '1px solid #e4e4e7', padding: '20px 0', cursor: 'pointer' }} onClick={() => setOpen(open === i ? null : i)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                <span style={{ fontSize: 15, fontWeight: 550, color: '#0a0a0a', lineHeight: 1.4 }}>{faq.q}</span>
                <div style={{
                  width: 28, height: 28, borderRadius: '50%',
                  border: '1.5px solid #e4e4e7',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0, transition: 'background 0.15s',
                  background: open === i ? '#0a0a0a' : 'transparent',
                  color: open === i ? '#fff' : '#0a0a0a'
                }}>
                  {open === i ? <Minus size={13} /> : <Plus size={13} />}
                </div>
              </div>
              {open === i && (
                <div style={{ fontSize: 14, color: '#52525b', lineHeight: 1.7, marginTop: 12, paddingRight: 44 }}>
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
