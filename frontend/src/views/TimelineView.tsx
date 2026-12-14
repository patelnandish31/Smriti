import React, { useState, useEffect } from 'react';
import { RefreshCw, Sparkles, X as XIcon, Filter, Layers } from 'lucide-react';
import { MemoryCard, Memory } from '../components/MemoryCard';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { API_BASE } from '../api';

interface TimelineViewProps {
  onTagClick?: (tag: string) => void;
  onSelectMemory?: (id: string) => void;
  onDeleteMemory?: (id: string) => void;
  activeFilterTag?: string | null;
  clearFilterTag?: () => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({
  onTagClick,
  onSelectMemory,
  onDeleteMemory,
  activeFilterTag,
  clearFilterTag
}) => {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSource, setSelectedSource] = useState<string>('all');

  const sources = [
    { id: 'all', label: 'All Sources', logo: null },
    { id: 'chatgpt', label: 'ChatGPT', logo: '/logos/chat_gpt.svg' },
    { id: 'claude', label: 'Claude', logo: '/logos/claude-app-logo_svgstack_com_36991787993474.svg' },
    { id: 'gemini', label: 'Gemini', logo: '/logos/gemini-app-logo_svgstack_com_37161787993549.svg' },
    { id: 'copilot', label: 'Copilot', logo: '/logos/copilot-app-logo_svgstack_com_36941787993498.svg' },
    { id: 'cursor', label: 'Cursor', logo: '/logos/cursor-ai-logo_svgstack_com_71301787994256.svg' },
    { id: 'opencode', label: 'OpenCode', logo: '/logos/opencode_logo.png' },
    { id: 'ollama', label: 'Ollama', logo: '/logos/ollama-logo_svgstack_com_71401787994282.svg' },
    { id: 'qwen', label: 'Qwen', logo: '/logos/qwenlm-app-logo_svgstack_com_37531787993612.svg' },
    { id: 'codex', label: 'Codex', logo: '/logos/Codex_OpenAi.png' },
    { id: 'deepseek', label: 'DeepSeek', logo: '/logos/deepseek-app-logo_svgstack_com_37081787993522.svg' },
    { id: 'grok', label: 'Grok', logo: '/logos/grok-ai-app-logo_svgstack_com_37211787993589.svg' },
    { id: 'mistral', label: 'Mistral', logo: '/logos/mistral-ai-app-logo_svgstack_com_37351787993569.svg' },
    { id: 'notion', label: 'Notion', logo: '/logos/notion-logo_svgstack_com_37381787996026.svg' },
    { id: 'web', label: 'Web Pages', logo: '/logos/google-chrome-logo-icon_svgstack_com_28051787993765.svg' },
    { id: 'x', label: 'Twitter', logo: '/logos/X.png' },
    { id: 'vscode', label: 'VS Code', logo: '/logos/visual-studio-code-logo_svgstack_com_31541787994215.svg' },
    { id: 'youtube', label: 'YouTube', logo: '/logos/youtube-ios-app-logo_svgstack_com_71531787993892.svg' },
    { id: 'email', label: 'Emails', logo: '/logos/google-gmail-ios-app-logo_svgstack_com_71551787993681.svg' },
  ];

  const fetchMemories = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/list`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: selectedSource,
          time_filter: 'all',
          tags: activeFilterTag ? [activeFilterTag] : undefined,
          limit: 50
        })
      });
      const data = await res.json();
      setMemories(data.memories || []);
    } catch {
      setMemories([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMemories();
  }, [selectedSource, activeFilterTag]);

  // Group memories by Date
  const groupMemoriesByDate = (items: Memory[]) => {
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    const groups: { [key: string]: Memory[] } = {
      Today: [],
      Yesterday: [],
      'This Week': [],
      Earlier: []
    };

    items.forEach((item) => {
      if (!item.timestamp) {
        groups['Earlier'].push(item);
        return;
      }
      const itemDate = new Date(item.timestamp).toDateString();
      const itemTime = new Date(item.timestamp).getTime();
      const now = Date.now();

      if (itemDate === today) {
        groups['Today'].push(item);
      } else if (itemDate === yesterday) {
        groups['Yesterday'].push(item);
      } else if (now - itemTime < 7 * 86400000) {
        groups['This Week'].push(item);
      } else {
        groups['Earlier'].push(item);
      }
    });

    return groups;
  };

  const grouped = groupMemoriesByDate(memories);

  return (
    <div style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Header section */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
              Timeline
            </h2>
            <Badge variant="outline">{memories.length} item{memories.length !== 1 ? 's' : ''}</Badge>
          </div>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
            Chronological log of everything you've remembered across connected tools.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchMemories}
          icon={<RefreshCw size={14} className={loading ? 'spin' : ''} />}
        >
          Refresh
        </Button>
      </div>

      {/* Source & Tag Filter Bar with Exact Brand Logos */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        overflowX: 'auto',
        borderBottom: '1px solid var(--border)',
        padding: '0 0 16px 0',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-tertiary)', fontSize: '12px', paddingRight: '6px' }}>
          <Filter size={13} />
          <span>Filter:</span>
        </div>

        {sources.map((src) => {
          const isSelected = selectedSource === src.id;
          return (
            <button
              key={src.id}
              onClick={() => setSelectedSource(src.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '6px 13px',
                borderRadius: 'var(--radius-sm)',
                border: isSelected ? '1px solid var(--accent)' : '1px solid var(--border)',
                background: isSelected ? 'var(--accent)' : 'var(--surface)',
                color: isSelected ? 'var(--on-accent)' : 'var(--text-primary)',
                fontSize: '12.5px',
                fontWeight: isSelected ? 600 : 500,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
                boxShadow: isSelected ? '0 1px 4px rgba(0,0,0,0.12)' : 'none',
              }}
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.background = 'var(--surface-secondary)';
                  e.currentTarget.style.borderColor = 'var(--border-focus)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.background = 'var(--surface)';
                  e.currentTarget.style.borderColor = 'var(--border)';
                }
              }}
            >
              {src.logo ? (
                <img
                  src={src.logo}
                  alt={src.label}
                  style={{ width: '16px', height: '16px', objectFit: 'contain', flexShrink: 0 }}
                />
              ) : (
                <Layers size={14} color={isSelected ? 'var(--on-accent)' : 'var(--text-tertiary)'} />
              )}
              <span>{src.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tag Filter - shown below source bar */}
      {activeFilterTag && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 0 12px 0',
        }}>
          <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 500 }}>Tag filter:</span>
          <button
            onClick={clearFilterTag}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--pink-border)',
              background: 'var(--pink-soft)',
              color: 'var(--pink)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              fontFamily: 'var(--font-mono)',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--pink)';
              e.currentTarget.style.color = 'var(--on-pink)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--pink-soft)';
              e.currentTarget.style.color = 'var(--pink)';
            }}
          >
            #{activeFilterTag} <XIcon size={12} />
          </button>
        </div>
      )}

      {/* Memory Timeline Feed */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '36px' }}>
        {Object.keys(grouped).map((groupKey) => {
          const groupItems = grouped[groupKey];
          if (groupItems.length === 0) return null;

          return (
            <div key={groupKey} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Group Section Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {groupKey}
                </h3>
                <Badge variant="outline">{groupItems.length}</Badge>
                <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
              </div>

              {/* Group Items Rail */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative', paddingLeft: '24px' }}>
                {/* Vertical Rail Line */}
                <div style={{
                  position: 'absolute',
                  left: '7px',
                  top: '16px',
                  bottom: '16px',
                  width: '2px',
                  background: 'var(--border)',
                  borderRadius: '2px'
                }} />

                {groupItems.map((item) => (
                  <div key={item.id} style={{ position: 'relative' }}>
                    {/* Node Dot on Rail */}
                    <div style={{
                      position: 'absolute',
                      left: '-22px',
                      top: '24px',
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      background: 'var(--accent)',
                      border: '2px solid var(--surface)',
                      boxShadow: '0 0 0 2px var(--border)',
                      zIndex: 2
                    }} />

                    <MemoryCard
                      memory={item}
                      onTagClick={onTagClick}
                      onViewDetails={onSelectMemory}
                      onDelete={onDeleteMemory}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {memories.length === 0 && !loading && (
        <EmptyState
          icon={<Sparkles size={24} />}
          title="No memories captured yet"
          description="Save webpages using the Chrome extension or press Cmd+K to add your first quick note!"
        />
      )}
    </div>
  );
};
