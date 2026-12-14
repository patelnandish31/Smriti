import React, { useState } from 'react';
import {
  Copy,
  Trash2,
  Check,
  Star,
  FileText
} from 'lucide-react';

export interface Memory {
  id: string;
  source: string;
  type?: string;
  title: string;
  summary: string;
  tags?: string[];
  timestamp: string;
  importance?: number;
  word_count?: number;
}

interface MemoryCardProps {
  memory: Memory;
  onTagClick?: (tag: string) => void;
  onDelete?: (id: string) => void;
  onViewDetails?: (id: string) => void;
}

export const getSourceLogoInfo = (source: string): { logo: string; name: string } | null => {
  if (!source) return null;
  const s = source.toLowerCase();
  if (s.includes('chatgpt') || s.includes('gpt')) return { logo: '/logos/chat_gpt.svg', name: 'ChatGPT' };
  if (s.includes('claude')) return { logo: '/logos/claude-app-logo_svgstack_com_36991787993474.svg', name: 'Claude' };
  if (s.includes('gemini')) return { logo: '/logos/gemini-app-logo_svgstack_com_37161787993549.svg', name: 'Gemini' };
  // opencode BEFORE vscode/code: 'opencode' contains 'code'
  if (s.includes('opencode')) return { logo: '/logos/opencode_logo.png', name: 'OpenCode' };
  if (s.includes('codex')) return { logo: '/logos/Codex_OpenAi.png', name: 'Codex' };
  if (s.includes('vscode') || s === 'code' || s.includes('visual studio')) return { logo: '/logos/visual-studio-code-logo_svgstack_com_31541787994215.svg', name: 'VS Code' };
  if (s.includes('copilot')) return { logo: '/logos/copilot-app-logo_svgstack_com_36941787993498.svg', name: 'Copilot' };
  if (s.includes('cursor')) return { logo: '/logos/cursor-ai-logo_svgstack_com_71301787994256.svg', name: 'Cursor' };
  if (s.includes('ollama')) return { logo: '/logos/ollama-logo_svgstack_com_71401787994282.svg', name: 'Ollama' };
  if (s.includes('qwen')) return { logo: '/logos/qwenlm-app-logo_svgstack_com_37531787993612.svg', name: 'Qwen' };
  if (s.includes('deepseek')) return { logo: '/logos/deepseek-app-logo_svgstack_com_37081787993522.svg', name: 'DeepSeek' };
  if (s.includes('grok')) return { logo: '/logos/grok-ai-app-logo_svgstack_com_37211787993589.svg', name: 'Grok' };
  if (s.includes('mistral')) return { logo: '/logos/mistral-ai-app-logo_svgstack_com_37351787993569.svg', name: 'Mistral' };
  if (s.includes('youtube') || s.includes('video')) return { logo: '/logos/youtube-ios-app-logo_svgstack_com_71531787993892.svg', name: 'YouTube' };
  if (s.includes('email') || s.includes('mail') || s.includes('gmail')) return { logo: '/logos/google-gmail-ios-app-logo_svgstack_com_71551787993681.svg', name: 'Gmail' };
  if (s === 'x' || s.includes('twitter')) return { logo: '/logos/X.png', name: 'Twitter' };
  if (s.includes('notion')) return { logo: '/logos/notion-logo_svgstack_com_37381787996026.svg', name: 'Notion' };
  if (s.includes('web') || s.includes('http') || s.includes('chrome')) return { logo: '/logos/google-chrome-logo-icon_svgstack_com_28051787993765.svg', name: 'Web' };
  return null;
};

export const MemoryCard: React.FC<MemoryCardProps> = ({
  memory,
  onTagClick,
  onDelete,
  onViewDetails
}) => {
  const [copied, setCopied] = useState(false);
  const [hovered, setHovered] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    const textToCopy = `${memory.title}\n\n${memory.summary}`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · ' + date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const logoInfo = getSourceLogoInfo(memory.source);

  return (
    <div
      onClick={() => onViewDetails?.(memory.id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        cursor: 'pointer',
        position: 'relative',
        background: hovered ? 'var(--surface)' : 'var(--surface-secondary)',
        border: `1px solid ${hovered ? 'var(--border-focus)' : 'var(--border)'}`,
        borderRadius: 'var(--radius-md)',
        boxShadow: hovered ? 'var(--shadow-card)' : 'none',
        transition: 'all 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Top Header Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Real Exact Source Logo */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '3px 8px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
          }}>
            {logoInfo ? (
              <img
                src={logoInfo.logo}
                alt={logoInfo.name}
                style={{ width: '22px', height: '22px', objectFit: 'contain', flexShrink: 0 }}
              />
            ) : (
              <FileText size={14} color="var(--text-secondary)" />
            )}
            <span style={{
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--text-primary)',
              textTransform: 'capitalize',
            }}>
              {logoInfo ? logoInfo.name : memory.source}
            </span>
          </div>

          {/* Timestamp */}
          <span style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
            {formatDate(memory.timestamp)}
          </span>
        </div>

        {/* Right Actions & Importance Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {memory.importance !== undefined && memory.importance >= 0.6 && (
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 600,
                color: 'var(--pink)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '2px 7px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--pink-soft)',
                border: '1px solid var(--pink-border)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              <Star size={10} fill="var(--pink)" color="var(--pink)" />
              {(memory.importance * 10).toFixed(1)}
            </span>
          )}

          <button
            onClick={handleCopy}
            title="Copy Memory Summary"
            style={{
              background: 'transparent',
              border: 'none',
              color: copied ? 'var(--success)' : 'var(--text-tertiary)',
              cursor: 'pointer',
              padding: '5px',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              alignItems: 'center',
              transition: 'all 0.15s ease',
              opacity: hovered || copied ? 1 : 0.5,
            }}
            onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
            onMouseLeave={(e) => e.currentTarget.style.color = copied ? 'var(--success)' : 'var(--text-tertiary)'}
          >
            {copied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
          </button>

          {onDelete && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(memory.id);
              }}
              title="Delete Memory"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-tertiary)',
                cursor: 'pointer',
                padding: '5px',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                alignItems: 'center',
                transition: 'all 0.15s ease',
                opacity: hovered ? 1 : 0.4,
              }}
              onMouseEnter={(e) => e.currentTarget.style.color = 'var(--error)'}
              onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-tertiary)'}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Title & Summary */}
      <div>
        <h3 style={{
          fontSize: '15px',
          fontWeight: 600,
          color: 'var(--text-primary)',
          marginBottom: '6px',
          lineHeight: 1.35,
          letterSpacing: '-0.01em'
        }}>
          {memory.title || 'Untitled Memory'}
        </h3>
        <p style={{
          fontSize: '13px',
          color: 'var(--text-secondary)',
          lineHeight: 1.6,
          margin: 0,
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}>
          {memory.summary}
        </p>
      </div>

      {/* Tags Chips */}
      {memory.tags && memory.tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '2px' }}>
          {memory.tags.slice(0, 6).map((tag) => (
            <span
              key={tag}
              onClick={(e) => {
                e.stopPropagation();
                onTagClick?.(tag);
              }}
              style={{
                fontSize: '11px',
                color: 'var(--pink)',
                background: 'var(--pink-soft)',
                padding: '3px 9px',
                borderRadius: '6px',
                fontFamily: 'var(--font-mono)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                border: '1px solid var(--pink-border)',
                fontWeight: 500,
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--pink-border)';
                e.currentTarget.style.color = 'var(--text-primary)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'var(--pink-soft)';
                e.currentTarget.style.color = 'var(--pink)';
              }}
            >
              #{tag}
            </span>
          ))}
          {memory.tags.length > 6 && (
            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', padding: '3px 6px', fontFamily: 'var(--font-mono)' }}>
              +{memory.tags.length - 6} more
            </span>
          )}
        </div>
      )}
    </div>
  );
};
