import React, { useState, useEffect } from 'react';
import { FolderOpen, Tag as TagIcon, MessageSquare, Globe, Video, Mail, FileText, Code, Sparkles, Hash } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { API_BASE } from '../api';

interface SourceFacet { source: string; count: number }
interface TagFacet { tag: string; count: number }

interface VaultViewProps {
  onTagSelect: (tag: string | null) => void;
}

const SOURCE_META: Record<string, { label: string; icon: any; color: string }> = {
  chatgpt: { label: 'AI Conversations', icon: MessageSquare, color: 'var(--color-ai)' },
  claude: { label: 'AI Conversations', icon: MessageSquare, color: 'var(--color-ai)' },
  gemini: { label: 'AI Conversations', icon: MessageSquare, color: 'var(--color-ai)' },
  web: { label: 'Web & Articles', icon: Globe, color: 'var(--color-web)' },
  x: { label: 'X / Twitter', icon: Sparkles, color: 'var(--color-social)' },
  youtube: { label: 'Video & Media', icon: Video, color: 'var(--color-media)' },
  email: { label: 'Emails', icon: Mail, color: 'var(--color-mail)' },
  vscode: { label: 'Code Sessions', icon: Code, color: 'var(--color-code)' },
  opencode: { label: 'Code Sessions', icon: Code, color: 'var(--color-code)' },
  cursor: { label: 'Code Sessions', icon: Code, color: 'var(--color-code)' },
  codex: { label: 'Code Sessions', icon: Code, color: 'var(--color-code)' },
  copilot: { label: 'Code Sessions', icon: Code, color: 'var(--color-code)' },
};

function getSourceDetails(source: string) {
  return (
    SOURCE_META[source] || { label: source.charAt(0).toUpperCase() + source.slice(1), icon: FileText, color: 'var(--accent)' }
  );
}

export const VaultView: React.FC<VaultViewProps> = ({ onTagSelect }) => {
  const [sources, setSources] = useState<SourceFacet[]>([]);
  const [tags, setTags] = useState<TagFacet[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/facets`);
        const data = await res.json();
        setSources(Array.isArray(data?.sources) ? data.sources : []);
        setTags(Array.isArray(data?.tags) ? data.tags : []);
      } catch {
        setSources([]);
        setTags([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Group sources into categories
  const grouped = new Map<string, { label: string; icon: any; color: string; count: number }>();
  for (const s of sources) {
    const meta = getSourceDetails(s.source);
    const key = `${meta.label}-${meta.color}`;
    const existing = grouped.get(key);
    if (existing) existing.count += s.count;
    else grouped.set(key, { label: meta.label, icon: meta.icon, color: meta.color, count: s.count });
  }
  const cards = [...grouped.entries()].sort((a, b) => b[1].count - a[1].count);

  if (loading) return <LoadingState message="Loading knowledge base…" />;

  return (
    <div style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '40px' }}>
      {/* Header */}
      <div>
        <h2 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px 0', letterSpacing: '-0.02em' }}>
          Knowledge
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
          Everything you've remembered, organized by where it came from.
        </p>
      </div>

      {/* Source Collections */}
      {cards.length > 0 && (
        <section>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Collections</h3>
            <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' }}>
            {cards.map(([key, c]) => {
              const Icon = c.icon;
              return (
                <button
                  key={key}
                  onClick={() => onTagSelect(null)}
                  style={{
                    padding: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontFamily: 'inherit',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-card)',
                    transition: 'background 0.15s ease, box-shadow 0.15s ease',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-secondary)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--surface-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: c.color,
                      flexShrink: 0,
                      border: '1px solid var(--border)',
                    }}
                  >
                    <Icon size={18} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 2px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {c.label}
                    </h4>
                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                      {c.count.toLocaleString()}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Tags / Topics */}
      {tags.length > 0 && (
        <section>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Topics</h3>
            <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
          </div>

          <div style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: '20px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            boxShadow: 'var(--shadow-card)',
          }}>
            {tags.map((t) => (
              <button
                key={t.tag}
                onClick={() => onTagSelect(t.tag)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '9999px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface-secondary)',
                  color: 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontFamily: 'var(--font-mono)',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--pink-border)';
                  e.currentTarget.style.color = 'var(--pink-strong)';
                  e.currentTarget.style.background = 'var(--pink-soft)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border)';
                  e.currentTarget.style.color = 'var(--text-secondary)';
                  e.currentTarget.style.background = 'var(--surface-secondary)';
                }}
              >
                <Hash size={11} />
                {t.tag}
                <span style={{
                  fontSize: '10px',
                  background: 'var(--surface)',
                  padding: '1px 6px',
                  borderRadius: '9999px',
                  color: 'var(--text-tertiary)',
                  border: '1px solid var(--border)',
                }}>
                  {t.count}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {cards.length === 0 && tags.length === 0 && (
        <EmptyState
          icon={<FolderOpen size={24} />}
          title="Your knowledge base is empty"
          description="Save webpages using the Chrome extension or press ⌘K to capture your first memory."
        />
      )}
    </div>
  );
};
