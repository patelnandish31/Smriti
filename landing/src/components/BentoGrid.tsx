import React from 'react';
import { GitBranch, Activity, Zap, CheckSquare, Layers } from 'lucide-react';

export const BentoGrid: React.FC = () => {
  const features = [
    {
      icon: <GitBranch size={24} />,
      title: 'A knowledge graph that remembers when',
      description: 'Facts are stored with validity windows, not overwritten. "Works at A" from March and "works at B" from August both survive. Ask what was true at any specific moment in time.',
      tag: 'FTS5 + GRAPH + TIME',
      visual: (
        <div style={{
          marginTop: '20px',
          background: '#fafafa',
          border: '1px solid #e4e4e7',
          borderRadius: '12px',
          padding: '20px',
        }}>
          <svg viewBox="0 0 560 80" fill="none" style={{ width: '100%', height: 'auto' }}>
            <line x1="60" y1="40" x2="200" y2="25" stroke="#e4e4e7" strokeWidth="1.5" />
            <line x1="60" y1="40" x2="200" y2="55" stroke="#e4e4e7" strokeWidth="1.5" />
            <line x1="200" y1="25" x2="360" y2="40" stroke="#e4e4e7" strokeDasharray="3 3" />
            <line x1="200" y1="55" x2="360" y2="40" stroke="#d4d4d8" strokeWidth="2" />
            <line x1="360" y1="40" x2="500" y2="40" stroke="#e4e4e7" strokeWidth="1.5" />
            <circle cx="60" cy="40" r="8" fill="#f4f4f5" stroke="#0a0a0a" strokeWidth="1.5" />
            <circle cx="200" cy="25" r="10" fill="#f4f4f5" stroke="#0a0a0a" strokeWidth="1.5" />
            <circle cx="200" cy="55" r="8" fill="#f4f4f5" stroke="#0a0a0a" strokeWidth="1.5" />
            <circle cx="360" cy="40" r="10" fill="#f4f4f5" stroke="#0a0a0a" strokeWidth="1.5" />
            <circle cx="500" cy="40" r="7" fill="#f4f4f5" stroke="#0a0a0a" strokeWidth="1.5" />
            <text x="280" y="20" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#71717a" textAnchor="middle">ended 12 Mar ↑</text>
            <text x="280" y="72" fontFamily="IBM Plex Mono, monospace" fontSize="9" fill="#71717a" textAnchor="middle">works_at • since 12 Mar</text>
          </svg>
        </div>
      ),
    },
    {
      icon: <Activity size={24} />,
      title: 'Forgets the way you do',
      description: 'Memories decay on a mathematical forgetting curve. Trivial items fade in days, while important ones linger for months. Query recall automatically strengthens them.',
      tag: 'EBBINGHAUS',
      visual: (
        <div style={{
          marginTop: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          <div style={{
            background: '#fff',
            border: '1px solid #e4e4e7',
            borderRadius: '8px',
            padding: '10px 14px',
            fontSize: '12px',
            fontFamily: 'IBM Plex Mono, monospace',
            display: 'flex',
            justifyContent: 'space-between',
          }}>
            <span>★ 9.3 • recalled ×6</span>
            <span style={{ color: '#0a0a0a' }}>Strengthened</span>
          </div>
          <div style={{
            background: '#fff',
            border: '1px solid #e4e4e7',
            borderRadius: '8px',
            padding: '10px 14px',
            fontSize: '12px',
            fontFamily: 'IBM Plex Mono, monospace',
            display: 'flex',
            justifyContent: 'space-between',
          }}>
            <span>★ 4.1 • fading</span>
            <span style={{ color: '#71717a' }}>Decaying</span>
          </div>
          <div style={{
            background: '#fafafa',
            border: '1px solid #e4e4e7',
            borderRadius: '8px',
            padding: '10px 14px',
            fontSize: '12px',
            fontFamily: 'IBM Plex Mono, monospace',
            display: 'flex',
            justifyContent: 'space-between',
          }}>
            <span>★ 1.2 • new</span>
            <span style={{ color: '#a1a1aa' }}>Fresh</span>
          </div>
        </div>
      ),
    },
    {
      icon: <Layers size={24} />,
      title: 'Model Context Protocol Native',
      description: 'Smriti acts as an MCP server out of the box. Your agents don\'t receive dumb pastes—they search via native protocol tool calls: memory_search, memory_facts, and memory_related.',
      tag: null,
      visual: null,
    },
    {
      icon: <Zap size={24} />,
      title: 'Summaries in 1.8 seconds',
      description: 'Captures are summarized and indexed locally by a Llama model via Groq\'s free API tier. Your API key is stored securely in your local environment, and your contents never leave your machine.',
      tag: null,
      visual: null,
    },
    {
      icon: <CheckSquare size={24} />,
      title: 'Wire memory into every IDE and client',
      description: 'Smriti automatically scans your file system, detects your installed editor clients, and configures MCP server settings with a single checkbox click.',
      tag: null,
      visual: (
        <div className="agent-chips" style={{
          marginTop: '20px',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '8px',
        }}>
          {['Claude Desktop', 'Cursor IDE', 'VS Code', 'Claude Code', 'Cline', 'Windsurf', 'Gemini CLI'].map((agent, i) => (
            <div key={i} style={{
              background: '#fafafa',
              border: '1px solid #e4e4e7',
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '11px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}>
              <span style={{ color: '#0a0a0a' }}>✓</span>
              {agent}
            </div>
          ))}
        </div>
      ),
    },
  ];

  return (
    <section id="features-bento" style={{ padding: '96px 0', backgroundColor: '#fafafa' }}>
      <div className="wrap">
        {/* Section header */}
        <div className="kicker" style={{ marginBottom: '16px' }}>
          <span className="kicker-dot" />UNDER THE HOOD
        </div>
          <h2 style={{
            fontSize: 'clamp(28px, 4vw, 44px)',
            fontWeight: 400,
            lineHeight: 1.1,
            letterSpacing: '-.03em',
            maxWidth: 600,
            marginBottom: '16px',
            fontFamily: 'Inter, system-ui, sans-serif',
            color: '#1a1a1a',
          }}>
            Built like a memory,<br />
            not just a database.
          </h2>
        <p style={{
          fontSize: 15,
          color: '#52525b',
          lineHeight: 1.65,
          maxWidth: 560,
          marginBottom: '56px',
        }}>
          Real memory is associative, fades, and sometimes contradicts itself. Smriti models all of it on top of a highly optimized local SQLite engine.
        </p>

        {/* Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, 1fr)',
          gap: '16px',
        }}>
          {features.map((f, i) => {
            const spans: Record<number, number> = { 0: 4, 1: 2, 2: 3, 3: 3, 4: 6 };
            const rows: Record<number, number> = { 1: 2 };
            return (
              <div
                key={i}
                style={{
                  gridColumn: `span ${spans[i]}`,
                  gridRow: `span ${rows[i] || 1}`,
                  background: '#fff',
                  border: '1px solid #e4e4e7',
                  borderRadius: '16px',
                  padding: '32px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  position: f.tag ? 'relative' : 'static',
                }}
              >
                {f.tag && (
                  <span style={{
                    position: 'absolute',
                    top: '16px',
                    right: '20px',
                    fontFamily: 'IBM Plex Mono, monospace',
                    fontSize: '10px',
                    color: '#71717a',
                    letterSpacing: '0.06em',
                  }}>
                    {f.tag}
                  </span>
                )}
                <div style={{ color: '#0a0a0a', opacity: 0.7 }}>
                  {f.icon}
                </div>
                <h4 style={{
                  fontSize: '17px',
                  fontWeight: 400,
                  lineHeight: 1.3,
                  color: '#1a1a1a',
                  fontFamily: 'Inter, system-ui, sans-serif',
                  letterSpacing: '-.03em',
                }}>
                  {f.title}
                </h4>
                <p style={{
                  fontSize: '13.5px',
                  color: '#52525b',
                  lineHeight: 1.6,
                  flex: 1,
                }}>
                  {f.description}
                </p>
                {f.visual && f.visual}
              </div>
            );
          })}
        </div>

        <style>{`
          @media (max-width: 900px) {
            #features-bento > div > div {
              grid-template-columns: 1fr !important;
            }
            #features-bento > div > div > div {
              grid-column: span 1 !important;
              grid-row: auto !important;
            }
            .agent-chips {
              grid-template-columns: repeat(2, 1fr) !important;
            }
          }
        `}</style>
      </div>
    </section>
  );
};
