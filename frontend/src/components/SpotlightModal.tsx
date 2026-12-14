import React, { useState, useEffect, useRef } from 'react';
import { Search, Link as LinkIcon, PlusCircle, X, Loader2, FileText, CheckCircle2 } from 'lucide-react';
import { MemoryCard, Memory } from './MemoryCard';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { API_BASE } from '../api';

interface SpotlightModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMemoryStored?: () => void;
  onSelectMemory?: (id: string) => void;
}

export const SpotlightModal: React.FC<SpotlightModalProps> = ({
  isOpen,
  onClose,
  onMemoryStored,
  onSelectMemory
}) => {
  const [activeTab, setActiveTab] = useState<'search' | 'url' | 'note'>('search');
  const [query, setQuery] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [searchResults, setSearchResults] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
      setStatusMsg(null);
    }
  }, [isOpen, activeTab]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (activeTab === 'search' && query.trim()) {
      const timer = setTimeout(() => {
        executeSearch();
      }, 300);
      return () => clearTimeout(timer);
    } else if (!query.trim()) {
      setSearchResults([]);
    }
  }, [query, activeTab]);

  const executeSearch = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, source: 'all', time_filter: 'all', top_k: 8 })
      });
      const data = await res.json();
      setSearchResults(data.results || []);
    } catch {
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleStoreUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setLoading(true);
    setStatusMsg(null);

    try {
      const res = await fetch(`${API_BASE}/api/store-from-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg({ type: 'success', text: `Saved page! ID: ${data.id}` });
        setUrlInput('');
        onMemoryStored?.();
      } else {
        setStatusMsg({ type: 'error', text: data.detail || 'Failed to fetch page' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: 'Error connecting to memory server' });
    } finally {
      setLoading(false);
    }
  };

  const handleStoreNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setLoading(true);
    setStatusMsg(null);

    try {
      const res = await fetch(`${API_BASE}/api/store`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: 'note://local',
          title: noteTitle.trim() || 'Quick Note',
          content: noteContent.trim(),
          extra: { source: 'quick_capture' }
        })
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg({ type: 'success', text: `Note stored into Smriti!` });
        setNoteTitle('');
        setNoteContent('');
        onMemoryStored?.();
      } else {
        setStatusMsg({ type: 'error', text: data.detail || 'Failed to store note' });
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Error connecting to memory server' });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.4)',
        backdropFilter: 'blur(2px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '80px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '680px',
          maxHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-modal)',
          overflow: 'hidden',
          animation: 'fade-in 0.15s ease-out',
        }}
      >
        {/* Modal Tabs Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--surface-secondary)',
          }}
        >
          <div style={{ display: 'flex', gap: '4px' }}>
            <Button
              variant={activeTab === 'search' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveTab('search')}
              icon={<Search size={14} />}
            >
              Search Memories
            </Button>
            <Button
              variant={activeTab === 'url' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveTab('url')}
              icon={<LinkIcon size={14} />}
            >
              Fetch URL
            </Button>
            <Button
              variant={activeTab === 'note' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveTab('note')}
              icon={<PlusCircle size={14} />}
            >
              Quick Note
            </Button>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            icon={<X size={16} />}
          />
        </div>

        {/* Tab Body */}
        <div style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
          {statusMsg && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '13px',
                marginBottom: '16px',
                background: statusMsg.type === 'success' ? 'rgba(22, 163, 74, 0.1)' : 'rgba(220, 38, 38, 0.1)',
                color: statusMsg.type === 'success' ? 'var(--success)' : 'var(--error)',
                border: `1px solid ${statusMsg.type === 'success' ? 'rgba(22, 163, 74, 0.2)' : 'rgba(220, 38, 38, 0.2)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <X size={16} />}
              {statusMsg.text}
            </div>
          )}

          {activeTab === 'search' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ position: 'relative' }}>
                <Input
                  ref={inputRef}
                  placeholder="Search keywords, topics, code or tags..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  icon={<Search size={16} />}
                  style={{
                    fontSize: '15px',
                    padding: '12px 12px 12px 36px',
                  }}
                />
                {loading && (
                  <Loader2 size={16} className="spin" style={{ position: 'absolute', right: '12px', top: '14px', color: 'var(--text-secondary)' }} />
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {searchResults.map((item) => (
                  <MemoryCard
                    key={item.id}
                    memory={item}
                    onViewDetails={(id) => {
                      onSelectMemory?.(id);
                      onClose();
                    }}
                  />
                ))}
                {query.trim() && searchResults.length === 0 && !loading && (
                  <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '32px 0' }}>
                    No memories found matching "{query}"
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'url' && (
            <form onSubmit={handleStoreUrl} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <label style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Enter web page URL to scrape, summarize & index:
              </label>
              <Input
                ref={inputRef}
                type="url"
                required
                placeholder="https://example.com/article"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
              />
              <Button
                type="submit"
                disabled={loading || !urlInput.trim()}
                icon={loading ? <Loader2 size={16} className="spin" /> : <LinkIcon size={16} />}
                style={{ width: '100%', padding: '10px' }}
              >
                Fetch & Index Page
              </Button>
            </form>
          )}

          {activeTab === 'note' && (
            <form onSubmit={handleStoreNote} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <Input
                ref={inputRef}
                type="text"
                placeholder="Note Title (Optional)"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
              />
              <textarea
                required
                rows={6}
                placeholder="Type or paste your note, code snippet, or idea here..."
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  outline: 'none',
                  resize: 'none',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.15s ease'
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--border-focus)' }}
                onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border)' }}
              />
              <Button
                type="submit"
                disabled={loading || !noteContent.trim()}
                icon={loading ? <Loader2 size={16} className="spin" /> : <PlusCircle size={16} />}
                style={{ width: '100%', padding: '10px' }}
              >
                Save to Long-Term Memory
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

