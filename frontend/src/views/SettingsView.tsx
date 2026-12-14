import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Bot,
  Puzzle,
  Check,
  X,
  Loader2,
  FolderOpen,
  RefreshCw,
  Trash2,
  AlertCircle,
  Search,
  Eye,
  EyeOff,
  Save,
  Globe,
  Database,
  FlaskConical,
} from 'lucide-react';
import { API_BASE, openExternal } from '../api';

const isTauri = '__TAURI_INTERNALS__' in window;

interface AgentInfo {
  id: string;
  name: string;
  config_path: string;
  installed: boolean;
  configured: boolean;
}

interface ConfigureResult {
  id: string;
  name: string;
  ok: boolean;
  already?: boolean;
  error?: string;
}

const cardStyle: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  padding: '20px',
  boxShadow: 'var(--shadow-card)',
};

const btnPrimary: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '8px 14px',
  borderRadius: 'var(--radius-sm)',
  border: 'none',
  background: 'var(--accent)',
  color: 'var(--on-accent)',
  fontSize: '12.5px',
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
  transition: 'all 0.15s ease',
};

const btnGhost: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '8px 14px',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--border)',
  background: 'transparent',
  color: 'var(--text-secondary)',
  fontSize: '12.5px',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
  transition: 'all 0.15s ease',
};

const btnDanger: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '6px 12px',
  borderRadius: '8px',
  border: '1px solid color-mix(in srgb, var(--danger) 30%, transparent)',
  background: 'color-mix(in srgb, var(--danger) 8%, transparent)',
  color: 'var(--danger)',
  fontSize: '12px',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
  transition: 'all 0.15s ease',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 40px 10px 12px',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
  fontSize: '13px',
  outline: 'none',
  fontFamily: 'var(--font-mono)',
  transition: 'border-color 0.15s ease',
};

export const SettingsView: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'api' | 'agents' | 'embedding' | 'rag' | 'extension'>('api');

  // API Key state
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [keyState, setKeyState] = useState<'idle' | 'saving' | 'error' | 'success'>('idle');
  const [keyError, setKeyError] = useState('');

  // Embedding state — single unified card (pick → optional key → save).
  interface EmbeddingProviderMeta {
    id: string;
    name: string;
    description: string;
    dimension: number;
    requires_api_key: boolean;
    requires_download: boolean;
    api_key_docs_url: string;
    install_command: string;
    available: boolean;
    unavailable_reason: string | null;
  }
  interface EmbeddingStatus {
    provider: string;
    model: string;
    dimension: number;
    semantic_search_enabled: boolean;
    working: boolean;
    error: string | null;
    provider_info: any;
    providers: EmbeddingProviderMeta[];
    frozen: boolean;
    engine?: { frozen: boolean; dir: string };
    state?: 'ready' | 'indexing' | 'needs_key' | 'disabled' | 'error';
    headline?: string;
    total_memories?: number;
    indexed_memories?: number;
    needs_backfill?: boolean;
    backfill_running?: boolean;
  }
  const [embStatus, setEmbStatus] = useState<EmbeddingStatus | null>(null);
  const [embLoading, setEmbLoading] = useState(true);
  const [embProvider, setEmbProvider] = useState('');
  const [embApiKey, setEmbApiKey] = useState('');
  const [embApiUrl, setEmbApiUrl] = useState('');
  const [embKeyState, setEmbKeyState] = useState<'idle' | 'saving' | 'error' | 'success'>('idle');
  const [embKeyError, setEmbKeyError] = useState('');
  const [embSavedMsg, setEmbSavedMsg] = useState('');
  const [ollamaPulling, setOllamaPulling] = useState(false);

  // RAG index state (memories total vs chunk-indexed)
  interface RagBackfill {
    running: boolean;
    total: number;
    processed: number;
    indexed: number;
    failed: number;
    started_at: string | null;
    finished_at: string | null;
    error: string | null;
  }
  interface RagStatus {
    total_memories: number;
    indexed_memories: number;
    total_chunks: number;
    collection: string | null;
    provider: string;
    dimension: number;
    coverage: number;
    needs_backfill: boolean;
    backfill: RagBackfill;
  }
  const [ragStatus, setRagStatus] = useState<RagStatus | null>(null);
  const [ragError, setRagError] = useState('');

  // Agent state
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [agentResults, setAgentResults] = useState<ConfigureResult[] | null>(null);
  const [agentsBusy, setAgentsBusy] = useState(false);
  const [removingAgent, setRemovingAgent] = useState<string | null>(null);

  // Extension state
  const [extPath, setExtPath] = useState<string | null>(null);

  useEffect(() => {
    if (activeSection === 'api') {
      fetch(`${API_BASE}/api/setup/status`)
        .then((r) => r.json())
        .then((s) => {
          if (s.has_api_key) {
            setApiKey('gsk_••••••••••••••••');
            setKeyState('success');
          } else {
            setApiKey('');
            setKeyState('idle');
          }
        })
        .catch(() => setKeyState('idle'));
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === 'agents') {
      fetch(`${API_BASE}/api/setup/agents`)
        .then((r) => r.json())
        .then((d) => {
          const list: AgentInfo[] = d.agents || [];
          setAgents(list);
          setSelected(new Set(list.filter((a) => a.configured).map((a) => a.id)));
          setAgentResults(null);
        })
        .catch(() => setAgents([]));
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === 'extension' && isTauri) {
      (window as any).__TAURI_INTERNALS__.invoke('extension_path')
        .then(setExtPath)
        .catch(() => setExtPath(null));
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === 'extension' && !isTauri) {
      fetch(`${API_BASE}/api/extension/path`)
        .then((r) => r.json())
        .then((data) => {
          setExtPath(data.exists ? data.path : null);
        })
        .catch(() => setExtPath(null));
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === 'embedding') {
      refreshEmbStatus();
      fetchRagStatus();
    }
    if (activeSection === 'rag') {
      fetchRagStatus();
    }
  }, [activeSection]);

  // Poll embedding + RAG status while a backfill is running (either tab).
  // The poll refreshes the header without flashing the full-page loader.
  useEffect(() => {
    if ((activeSection !== 'embedding' && activeSection !== 'rag') || !ragStatus?.backfill.running) return;
    const t = setInterval(async () => {
      fetchRagStatus();
      try {
        const res = await fetch(`${API_BASE}/api/embedding/status`);
        if (res.ok) setEmbStatus(await res.json());
      } catch { /* keep previous state */ }
    }, 2000);
    return () => clearInterval(t);
  }, [activeSection, ragStatus?.backfill.running]);

  const updateApiKey = async () => {
    setKeyState('saving');
    setKeyError('');
    try {
      const res = await fetch(`${API_BASE}/api/setup/groq-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: apiKey.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not validate the key');
      setKeyState('success');
      try {
        await fetch(`${API_BASE}/api/setup/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: 'api_key' }),
        });
      } catch {}
    } catch (err: any) {
      setKeyState('error');
      setKeyError(err.message || 'Something went wrong');
    }
  };

  const configureAgents = async () => {
    setAgentsBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/setup/agents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [...selected] }),
      });
      const data = await res.json();
      setAgentResults(data.results || []);
      // Refresh agent list
      const refreshRes = await fetch(`${API_BASE}/api/setup/agents`);
      const refreshData = await refreshRes.json();
      setAgents(refreshData.agents || []);
      setSelected(new Set(refreshData.agents?.filter((a: AgentInfo) => a.configured).map((a: AgentInfo) => a.id) || []));
      try {
        await fetch(`${API_BASE}/api/setup/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: 'agents' }),
        });
      } catch {}
    } catch {
      setAgentResults([]);
    } finally {
      setAgentsBusy(false);
    }
  };

  const removeAgent = async (agentId: string) => {
    if (!window.confirm('Remove Smriti MCP configuration from this agent?')) return;
    setRemovingAgent(agentId);
    try {
      const res = await fetch(`${API_BASE}/api/setup/agents/remove`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: agentId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to remove agent');
      // Refresh agent list
      const refreshRes = await fetch(`${API_BASE}/api/setup/agents`);
      const refreshData = await refreshRes.json();
      setAgents(refreshData.agents || []);
      setSelected(new Set(refreshData.agents?.filter((a: AgentInfo) => a.configured).map((a: AgentInfo) => a.id) || []));
    } catch (err: any) {
      alert(err.message || 'Failed to remove agent');
    } finally {
      setRemovingAgent(null);
    }
  };

  const openExtensionFolder = async () => {
    if (!extPath) return;
    try {
      await (window as any).__TAURI_INTERNALS__.invoke('open_in_explorer', { path: extPath });
    } catch { /* noop */ }
  };

  const toggleAgent = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ── Embedding handlers: one flow — pick, optionally key, save (validates server-side) ──

  const refreshEmbStatus = async () => {
    setEmbLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/embedding/status`);
      const s = await res.json();
      setEmbStatus(s);
      // Draft follows the saved provider; typing a key never disturbs it.
      setEmbProvider((draft) => draft || s.provider || 'none');
      setEmbApiKey('');
    } catch {
      setEmbStatus(null);
    } finally {
      setEmbLoading(false);
    }
  };

  const pickEmbProvider = (providerId: string) => {
    setEmbProvider(providerId);
    setEmbApiKey('');
    setEmbKeyState('idle');
    setEmbKeyError('');
    setEmbSavedMsg('');
  };

  const saveEmbeddingConfig = async () => {
    if (embKeyState === 'saving' || ollamaPulling) return; // no double-submit
    setEmbKeyState('saving');
    setEmbKeyError('');
    setEmbSavedMsg('');
    try {
      const res = await fetch(`${API_BASE}/api/embedding/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: embProvider,
          api_key: embApiKey || null,
          api_url: embApiUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to save config');
      setEmbKeyState('success');
      setEmbSavedMsg(data.backfill_started
        ? `${data.model || embProvider} is on — indexing older memories in the background.`
        : `${data.model || embProvider} is on — key checked and saved.`);
      try {
        await fetch(`${API_BASE}/api/setup/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: 'embedding' }),
        });
      } catch {}
      await refreshEmbStatus();
      await fetchRagStatus();
    } catch (err: any) {
      setEmbKeyState('error');
      setEmbKeyError(err.message || 'Failed to save config');
    }
  };

  const pickOllamaPull = async () => {
    if (ollamaPulling || embKeyState === 'saving') return;
    setOllamaPulling(true);
    setEmbKeyError('');
    try {
      const res = await fetch(`${API_BASE}/api/embedding/ollama-pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'nomic-embed-text', api_url: embApiUrl || 'http://localhost:11434' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to pull model');
      // Save config after pull
      await saveEmbeddingConfig();
    } catch (err: any) {
      setEmbKeyError(err.message || 'Failed to pull model');
      setEmbKeyState('error');
    } finally {
      setOllamaPulling(false);
    }
  };

  // ── RAG index handlers ──

  const fetchRagStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/rag/status`);
      if (res.ok) setRagStatus(await res.json());
    } catch { /* backend unreachable — leave previous state */ }
  };

  const startBackfill = async (force: boolean) => {
    if (force && !window.confirm('Re-embed every memory? This can take several minutes.')) return;
    if (ragStarting) return; // second click while the first is in flight
    setRagStarting(true);
    setRagError('');
    try {
      const res = await fetch(`${API_BASE}/api/rag/backfill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not start backfill');
      await fetchRagStatus();
    } catch (err: any) {
      setRagError(err.message || 'Could not start backfill');
    } finally {
      setRagStarting(false);
    }
  };

  // ── RAG test console (pure vector retrieval, no keyword mixing) ──
  interface RagTestChunk {
    chunk_index: number;
    distance: number;
    text: string;
  }
  interface RagTestResult {
    memory_id: string;
    title: string;
    source: string;
    chunks: RagTestChunk[];
  }
  const [ragQuery, setRagQuery] = useState('');
  const [ragTestResults, setRagTestResults] = useState<RagTestResult[] | null>(null);
  const [ragTestNote, setRagTestNote] = useState('');
  const [ragTesting, setRagTesting] = useState(false);
  const [ragStarting, setRagStarting] = useState(false);

  const runRagTest = async () => {
    const q = ragQuery.trim();
    if (!q) return;
    setRagTesting(true);
    setRagTestNote('');
    try {
      const res = await fetch(`${API_BASE}/api/rag/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, top_k: 5 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'RAG test failed');
      setRagTestResults(data.results || []);
      setRagTestNote(data.note || '');
    } catch (err: any) {
      setRagTestResults(null);
      setRagTestNote(err.message || 'RAG test failed');
    } finally {
      setRagTesting(false);
    }
  };

  // (The old two-step setup wizard folded into the single card below.)

  const navItems = [
    { id: 'api' as const, label: 'API Key', icon: KeyRound },
    { id: 'agents' as const, label: 'Agents', icon: Bot },
    { id: 'embedding' as const, label: 'Embedding', icon: Globe },
    { id: 'rag' as const, label: 'RAG Index', icon: Database },
    { id: 'extension' as const, label: 'Extension', icon: Puzzle },
  ];

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      {/* Settings Nav */}
      <div style={{
        width: '180px',
        padding: '16px 12px',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
        flexShrink: 0,
        background: 'var(--surface-secondary)',
      }}>
        <h3 style={{
          fontSize: '11px',
          fontWeight: 600,
          color: 'var(--text-tertiary)',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          padding: '8px 12px 12px',
        }}>
          Settings
        </h3>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                width: '100%',
                padding: '7px 12px',
                borderRadius: 'var(--radius-sm)',
                border: 'none',
                background: isActive ? 'var(--surface)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '13px',
                fontWeight: isActive ? 500 : 400,
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.12s ease',
                boxShadow: isActive ? 'var(--shadow-card)' : 'none',
                marginBottom: '2px',
              }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'var(--surface)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              <Icon size={15} color={isActive ? 'var(--accent)' : 'var(--text-tertiary)'} style={{ flexShrink: 0 }} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Settings Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '32px' }}>
        {/* ── API Key Section ── */}
        {activeSection === 'api' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '600px' }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                API Key
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Smriti uses Groq's free tier to summarize and tag memories. Your key stays on this machine.
              </p>
              {keyState !== 'success' && (
                <div style={{
                  padding: '10px 12px', borderRadius: '8px',
                  background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--accent-strong)', fontSize: '12px',
                  display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px',
                }}>
                  <AlertCircle size={14} />
                  Without a Groq key, summaries use basic defaults and entity extraction for the knowledge graph is limited. Add a key for better memory organization.
                </div>
              )}
            </div>

            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'var(--accent-soft)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--accent-strong)',
                }}>
                  <KeyRound size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>Groq API Key</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Used for summaries and entity extraction</div>
                </div>
              </div>

              <div style={{ position: 'relative', marginBottom: '12px' }}>
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => { setApiKey(e.target.value); setKeyState('idle'); }}
                  placeholder="gsk_..."
                  disabled={keyState === 'success'}
                  style={{ ...inputStyle, paddingRight: '80px', opacity: keyState === 'success' ? 0.6 : 1 }}
                />
                <button
                  onClick={() => setShowKey((s) => !s)}
                  style={{
                    position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                    background: 'transparent', border: 'none', color: 'var(--text-tertiary)',
                    fontSize: '11px', cursor: 'pointer', fontWeight: 600,
                    display: 'flex', alignItems: 'center', gap: '4px',
                  }}
                >
                  {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showKey ? 'HIDE' : 'SHOW'}
                </button>
              </div>

              {keyState === 'error' && (
                <div style={{
                  padding: '10px 12px', borderRadius: '8px',
                  background: 'color-mix(in srgb, var(--danger) 10%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
                  color: 'var(--danger)', fontSize: '12px',
                  display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px',
                }}>
                  <AlertCircle size={14} />
                  {keyError}
                </div>
              )}

              {keyState === 'success' && (
                <div style={{
                  padding: '10px 12px', borderRadius: '8px',
                  background: 'color-mix(in srgb, var(--success) 10%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--success) 28%, transparent)',
                  color: 'var(--success)', fontSize: '12px',
                  display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px',
                }}>
                  <Check size={14} />
                  API key is configured
                </div>
              )}

              <button
                onClick={updateApiKey}
                disabled={!apiKey.trim() || keyState === 'saving'}
                style={{
                  ...btnPrimary,
                  opacity: !apiKey.trim() || keyState === 'saving' ? 0.5 : 1,
                  cursor: !apiKey.trim() || keyState === 'saving' ? 'not-allowed' : 'pointer',
                }}
              >
                {keyState === 'saving' ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                {keyState === 'saving' ? 'Saving...' : 'Update Key'}
              </button>

              <button
                onClick={() => openExternal('https://console.groq.com/home')}
                style={{
                  marginLeft: '10px',
                  ...btnGhost,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                Get a free key
              </button>
            </div>
          </div>
        )}

        {/* ── Agents Section ── */}
        {activeSection === 'agents' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '650px' }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                AI Agents
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Choose which AI agents should have access to your memory graph via MCP.
              </p>
            </div>

            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'var(--accent-soft)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--accent-strong)',
                }}>
                  <Bot size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>Agent Configuration</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                    {agents.filter((a) => a.configured).length} configured · {agents.filter((a) => !a.configured && a.installed).length} available
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' }}>
                {agents.length === 0 && (
                  <p style={{ fontSize: '12.5px', color: 'var(--text-tertiary)' }}>
                    No agents detected on this machine.
                  </p>
                )}
                {agents.map((agent) => (
                  <label
                    key={agent.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      cursor: agent.installed ? 'pointer' : 'default',
                      background: agent.configured ? 'var(--accent-soft)' : 'var(--bg-inset)',
                      border: `1px solid ${agent.configured ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                      opacity: agent.installed ? 1 : 0.45,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <input
                      type="checkbox"
                      disabled={!agent.installed || agent.configured}
                      checked={agent.configured || (agent.installed && selected.has(agent.id))}
                      onChange={() => agent.installed && !agent.configured && toggleAgent(agent.id)}
                      style={{ accentColor: 'var(--accent-solid)', width: 15, height: 15 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '7px' }}>
                        {agent.name}
                        {agent.configured && (
                          <span style={{ fontSize: '10px', color: 'var(--success)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '3px' }}>
                            <Check size={11} /> connected
                          </span>
                        )}
                        {!agent.installed && (
                          <span style={{ fontSize: '10px', color: 'var(--text-tertiary)', fontWeight: 500 }}>not detected</span>
                        )}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {agent.config_path}
                      </div>
                    </div>
                    {agent.configured && (
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          removeAgent(agent.id);
                        }}
                        disabled={removingAgent === agent.id}
                        style={{
                          ...btnDanger,
                          opacity: removingAgent === agent.id ? 0.5 : 1,
                          cursor: removingAgent === agent.id ? 'not-allowed' : 'pointer',
                          flexShrink: 0,
                        }}
                        title="Remove MCP configuration"
                      >
                        {removingAgent === agent.id ? <Loader2 size={12} className="spin" /> : <Trash2 size={12} />}
                        Remove
                      </button>
                    )}
                  </label>
                ))}
              </div>

              {agentResults && (
                <div style={{
                  padding: '12px',
                  borderRadius: '8px',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                  marginBottom: '14px',
                }}>
                  {agentResults.map((r) => (
                    <div key={r.id} style={{
                      display: 'flex', alignItems: 'center', gap: '7px',
                      padding: '4px 0',
                      color: r.ok ? 'var(--success)' : 'var(--danger)',
                      fontSize: '12px',
                    }}>
                      {r.ok ? <Check size={13} /> : <X size={13} />}
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {r.ok
                          ? `${r.name}${r.already ? ' was already connected' : ' — MCP added'}`
                          : `${r.name} — failed: ${r.error}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={configureAgents}
                disabled={agentsBusy || selected.size === 0}
                style={{
                  ...btnPrimary,
                  opacity: agentsBusy || selected.size === 0 ? 0.5 : 1,
                  cursor: agentsBusy || selected.size === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                {agentsBusy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
                {agentsBusy ? 'Configuring...' : `Connect ${selected.size || ''} agent${selected.size === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        )}

        {/* ── Embedding Section ── */}
        {activeSection === 'embedding' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '650px' }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Embedding Provider
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Choose how Smriti generates embeddings for semantic search. You can switch providers anytime.
              </p>
            </div>

            {/* Unified semantic-search card (replaces the old two-step wizard) */}

            {/* Unified semantic-search card */}
            {
              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: 'var(--accent-soft)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'var(--accent-strong)',
                  }}>
                    <Globe size={16} />
                  </div>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>Semantic search</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                      {embLoading ? 'Loading…' : embStatus ? `${embStatus.provider === 'none' ? 'Off' : (embStatus.providers?.find((p) => p.id === embStatus.provider)?.name || embStatus.provider)} · ${embStatus.provider === 'none' ? 'keyword search only' : `${embStatus.dimension} dimensions`}` : 'Backend unreachable'}
                    </div>
                    {!embLoading && embStatus?.engine && (
                      <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', marginTop: '2px', fontFamily: 'var(--font-mono)' }} title={embStatus.engine.dir}>
                        Engine: {embStatus.engine.frozen ? 'installed app' : 'dev backend — close it to use the installed app'}
                      </div>
                    )}
                  </div>
                </div>

                {embLoading ? (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '20px' }}>
                    <Loader2 size={20} className="spin" />
                  </div>
                ) : embStatus ? (
                  <>
                    {/* Single status line — never contradicts itself */}
                    {embStatus.provider === 'none' ? (
                      <div style={{
                        padding: '10px 12px', borderRadius: '8px',
                        background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)', fontSize: '12px', marginBottom: '14px',
                        display: 'flex', alignItems: 'center', gap: '8px',
                      }}>
                        <Search size={14} style={{ flexShrink: 0 }} />
                        Keyword search only. Pick a provider below to search by meaning.
                      </div>
                    ) : embStatus.working ? (
                      <div style={{
                        padding: '10px 12px', borderRadius: '8px',
                        background: 'color-mix(in srgb, var(--success) 8%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--success) 28%, transparent)',
                        color: 'var(--success)', fontSize: '12px', marginBottom: '14px',
                        display: 'flex', alignItems: 'center', gap: '8px',
                      }}>
                        <Check size={14} style={{ flexShrink: 0 }} />
                        {(embStatus.providers?.find((p) => p.id === embStatus.provider)?.name || embStatus.provider)} is working — new memories are embedded automatically.
                      </div>
                    ) : (
                      <div style={{
                        padding: '10px 12px', borderRadius: '8px',
                        background: 'color-mix(in srgb, var(--danger) 10%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
                        color: 'var(--danger)', fontSize: '12px', marginBottom: '14px',
                        display: 'flex', alignItems: 'flex-start', gap: '8px',
                      }}>
                        <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
                        <span>
                          {(embStatus.providers?.find((p) => p.id === embStatus.provider)?.name || embStatus.provider)} isn&apos;t working.
                          {embStatus.error ? ` ${embStatus.error}` : ' Pick another provider or check the key below.'}
                        </span>
                      </div>
                    )}

                    {/* Provider picker — availability comes from the backend */}
                    <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Provider
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
                      {(embStatus.providers || []).map((p) => {
                        const isDraft = embProvider === p.id;
                        const isSaved = embStatus.provider === p.id;
                        const busy = embKeyState === 'saving' || ollamaPulling;
                        const disabled = !p.available || busy;
                        return (
                          <button
                            key={p.id}
                            disabled={disabled}
                            onClick={() => pickEmbProvider(p.id)}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '10px',
                              padding: '12px', borderRadius: '8px', width: '100%',
                              cursor: disabled ? 'not-allowed' : 'pointer',
                              background: isDraft ? 'var(--accent-soft)' : 'var(--bg-inset)',
                              border: `1px solid ${isDraft ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                              opacity: !p.available ? 0.55 : 1,
                              fontFamily: 'inherit', textAlign: 'left',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <input
                              type="radio"
                              checked={isDraft}
                              onChange={() => {}}
                              disabled={disabled}
                              style={{ accentColor: 'var(--accent-solid)', width: 15, height: 15, flexShrink: 0 }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                {p.name}
                                {isSaved && <span style={{ color: 'var(--success)', fontWeight: 600 }}> · in use</span>}
                              </div>
                              <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                {p.id === 'none' ? 'Keyword search only' : `${p.description} · ${p.dimension} dims`}
                              </div>
                              {!p.available && p.unavailable_reason && (
                                <div style={{ fontSize: '11px', color: 'var(--danger)', marginTop: '4px' }}>
                                  {p.unavailable_reason}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Per-provider extras */}
                    {(() => {
                      const draft = (embStatus.providers || []).find((p) => p.id === embProvider);
                      if (!draft) return null;
                      if (draft.requires_api_key) {
                        return (
                          <div style={{ marginBottom: '12px' }}>
                            <div style={{ position: 'relative', marginBottom: '8px' }}>
                              <input
                                type={showKey ? 'text' : 'password'}
                                value={embApiKey}
                                onChange={(e) => { setEmbApiKey(e.target.value); setEmbKeyState('idle'); setEmbKeyError(''); setEmbSavedMsg(''); }}
                                placeholder={embProvider === 'gemini' ? 'AIza...' : 'Enter API key'}
                                style={{ ...inputStyle, paddingRight: '80px' }}
                              />
                              <button
                                onClick={() => setShowKey((s) => !s)}
                                style={{
                                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                                  background: 'transparent', border: 'none', color: 'var(--text-tertiary)',
                                  fontSize: '11px', cursor: 'pointer', fontWeight: 600,
                                  display: 'flex', alignItems: 'center', gap: '4px',
                                }}
                              >
                                {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                                {showKey ? 'HIDE' : 'SHOW'}
                              </button>
                            </div>
                            {draft.api_key_docs_url && (
                              <button
                                onClick={() => openExternal(draft.api_key_docs_url)}
                                style={{ background: 'transparent', border: 'none', padding: 0, color: 'var(--accent-strong)', fontSize: '12px', cursor: 'pointer', fontWeight: 500 }}
                              >
                                Get a free key ↗
                              </button>
                            )}
                          </div>
                        );
                      }
                      if (embProvider === 'ollama') {
                        return (
                          <div style={{ marginBottom: '12px' }}>
                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                              Ollama must be running locally with the <code style={{ background: 'var(--bg-inset)', padding: '2px 6px', borderRadius: '4px' }}>nomic-embed-text</code> model.
                            </div>
                            <button
                              onClick={pickOllamaPull}
                              disabled={ollamaPulling || embKeyState === 'saving'}
                              style={{ ...btnGhost, opacity: ollamaPulling || embKeyState === 'saving' ? 0.5 : 1 }}
                            >
                              {ollamaPulling ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                              {ollamaPulling ? 'Downloading model…' : 'Download model & enable'}
                            </button>
                          </div>
                        );
                      }
                      if (embProvider === 'none') {
                        return (
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                            Search will use keywords only. You can switch back anytime.
                          </div>
                        );
                      }
                      return null;
                    })()}

                    {/* Single feedback line */}
                    {embKeyError && (
                      <div style={{
                        padding: '10px 12px', borderRadius: '8px',
                        background: 'color-mix(in srgb, var(--danger) 10%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
                        color: 'var(--danger)', fontSize: '12px', marginBottom: '12px',
                        display: 'flex', alignItems: 'flex-start', gap: '8px',
                      }}>
                        <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
                        <span>{embKeyError}</span>
                      </div>
                    )}
                    {embSavedMsg && !embKeyError && (
                      <div style={{
                        padding: '10px 12px', borderRadius: '8px',
                        background: 'color-mix(in srgb, var(--success) 10%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--success) 28%, transparent)',
                        color: 'var(--success)', fontSize: '12px', marginBottom: '12px',
                        display: 'flex', alignItems: 'center', gap: '8px',
                      }}>
                        <Check size={14} style={{ flexShrink: 0 }} />
                        <span>{embSavedMsg}</span>
                      </div>
                    )}

                    {/* One save button — validates server-side, always shows busy */}
                    {(() => {
                      const busy = embKeyState === 'saving' || ollamaPulling;
                      const draft = (embStatus.providers || []).find((p) => p.id === embProvider);
                      const needsKey = !!draft?.requires_api_key;
                      const canSave = !!draft && draft.available && !busy && (!needsKey || !!embApiKey.trim());
                      const label = busy ? 'Working…' : needsKey ? 'Save & enable' : embProvider === 'none' ? 'Turn off semantic search' : `Use ${draft?.name || 'provider'}`;
                      return (
                        <button
                          onClick={saveEmbeddingConfig}
                          disabled={!canSave}
                          style={{ ...btnPrimary, opacity: canSave ? 1 : 0.5, cursor: canSave ? 'pointer' : 'not-allowed', width: '100%', justifyContent: 'center' }}
                        >
                          {busy ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                          {label}
                        </button>
                      );
                    })()}

                    {/* RAG lives in its own section now — slim pointer only */}
                    {embStatus.provider !== 'none' && (
                      <button
                        onClick={() => setActiveSection('rag')}
                        style={{
                          ...btnGhost, width: '100%', justifyContent: 'flex-start',
                          marginTop: '12px',
                        }}
                      >
                        <Database size={13} />
                        {ragStatus
                          ? `RAG index: ${ragStatus.indexed_memories}/${ragStatus.total_memories} memories · open RAG Index →`
                          : 'RAG index status →'}
                      </button>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', padding: '12px 0' }}>
                    Couldn&apos;t reach the backend. Start it and reopen Settings.
                  </div>
                )}
              </div>
            }
          </div>
        )}

        {/* ── RAG Index Section: dashboard + backfill + pure-RAG test ── */}
        {activeSection === 'rag' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '650px' }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                RAG Index
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Enabled embeddings after using Smriti for a while? Older memories are keyword-only until you backfill them below.
                New saves are indexed automatically.
              </p>
            </div>

            {/* Status dashboard */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'var(--accent-soft)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--accent-strong)',
                }}>
                  <Database size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>Index Status</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                    {ragStatus ? `${ragStatus.provider} · ${ragStatus.dimension} dims · ${ragStatus.collection || 'no collection'}` : 'Loading…'}
                  </div>
                </div>
                <button onClick={fetchRagStatus} style={{ ...btnGhost, marginLeft: 'auto', padding: '6px 10px', fontSize: '11.5px' }}>
                  <RefreshCw size={12} /> Refresh
                </button>
              </div>
              {ragStatus ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginBottom: '12px' }}>
                    {[
                      { label: 'Memories', value: ragStatus.total_memories },
                      { label: 'Indexed', value: ragStatus.indexed_memories },
                      { label: 'Chunks', value: ragStatus.total_chunks },
                      { label: 'Coverage', value: `${Math.round(ragStatus.coverage * 100)}%` },
                    ].map((s) => (
                      <div key={s.label} style={{
                        background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)',
                        borderRadius: '8px', padding: '10px 8px', textAlign: 'center',
                      }}>
                        <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>{s.value}</div>
                        <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', marginTop: '2px' }}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ height: '6px', borderRadius: '3px', background: 'var(--border-subtle)', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', width: `${Math.round(ragStatus.coverage * 100)}%`,
                      background: 'var(--accent-strong)', transition: 'width 0.5s ease',
                    }} />
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>Loading index stats…</div>
              )}
            </div>

            {/* Backfill */}
            <div style={cardStyle}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Backfill missing embeddings
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                Embeds every memory that has no chunks yet. Runs in the background — you can keep using the app.
              </p>
              {ragStatus?.backfill.running ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  <Loader2 size={14} className="spin" />
                  Backfilling… {ragStatus.backfill.processed}/{ragStatus.backfill.total} memories
                  (indexed {ragStatus.backfill.indexed}{ragStatus.backfill.failed > 0 ? `, failed ${ragStatus.backfill.failed}` : ''})
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => startBackfill(false)}
                    disabled={!ragStatus?.needs_backfill || ragStarting}
                    style={{ ...btnPrimary, opacity: ragStatus?.needs_backfill && !ragStarting ? 1 : 0.5, cursor: ragStatus?.needs_backfill && !ragStarting ? 'pointer' : 'not-allowed' }}
                  >
                    {ragStarting ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                    {ragStarting ? 'Starting…' : ragStatus && !ragStatus.needs_backfill ? 'Index complete' : 'Backfill now'}
                  </button>
                  <button onClick={() => startBackfill(true)} style={{ ...btnGhost, padding: '6px 10px', fontSize: '11.5px' }}>
                    Re-index all
                  </button>
                </div>
              )}
              {ragStatus?.backfill.error && (
                <div style={{ fontSize: '11.5px', color: 'var(--danger)', marginTop: '8px' }}>
                  Last backfill error: {ragStatus.backfill.error}
                </div>
              )}
              {ragError && (
                <div style={{ fontSize: '11.5px', color: 'var(--danger)', marginTop: '8px' }}>
                  {ragError}
                </div>
              )}
            </div>

            {/* Pure-RAG test console */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'var(--accent-soft)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--accent-strong)',
                }}>
                  <FlaskConical size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>Test RAG retrieval</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Vector chunks only — no keyword mixing, with distances</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                <input
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') runRagTest(); }}
                  placeholder="Try a meaning-query, e.g. ideas about cooking…"
                  style={{ ...inputStyle, paddingRight: '12px' }}
                />
                <button
                  onClick={runRagTest}
                  disabled={ragTesting || !ragQuery.trim()}
                  style={{ ...btnPrimary, opacity: ragTesting || !ragQuery.trim() ? 0.5 : 1, whiteSpace: 'nowrap' }}
                >
                  {ragTesting ? <Loader2 size={14} className="spin" /> : <FlaskConical size={14} />}
                  Test
                </button>
              </div>
              {ragTestNote && (
                <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginBottom: '8px' }}>{ragTestNote}</div>
              )}
              {ragTestResults && ragTestResults.length === 0 && !ragTestNote && (
                <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>No chunk matched. Backfill first, or try different words.</div>
              )}
              {ragTestResults?.map((g) => (
                <div key={g.memory_id} style={{
                  border: '1px solid var(--border-subtle)', borderRadius: '8px',
                  padding: '10px 12px', marginBottom: '8px', background: 'var(--bg-inset)',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {g.title || g.memory_id}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{g.source}</div>
                  </div>
                  {g.chunks.map((c, i) => (
                    <div key={i} style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: i < g.chunks.length - 1 ? '6px' : 0 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--accent-strong)', marginRight: '6px' }}>
                        {c.distance.toFixed(4)}
                      </span>
                      {c.text.length > 220 ? `${c.text.slice(0, 220)}…` : c.text}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Extension Section ── */}
        {activeSection === 'extension' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '600px' }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '6px' }}>
                Browser Extension
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                Capture pages, bookmarks, and posts from your browser into Smriti.
              </p>
            </div>

            <div style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'var(--accent-soft)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--accent-strong)',
                }}>
                  <Puzzle size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>Chrome / Edge Extension</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Manifest V3 · Universal capture</div>
                </div>
              </div>

              <div style={{
                padding: '12px',
                borderRadius: '8px',
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-subtle)',
                marginBottom: '14px',
              }}>
                <h4 style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Installation Steps
                </h4>
                <ol style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingLeft: '16px', margin: 0 }}>
                  {[
                    'Open chrome://extensions in Chrome or Edge',
                    'Turn on "Developer mode" (top-right toggle)',
                    'Click "Load unpacked" and pick the smriti/extension folder',
                    'The extension icon will appear in your browser toolbar',
                  ].map((text, i) => (
                    <li key={i} style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {text}
                    </li>
                  ))}
                </ol>
              </div>

              {isTauri && extPath && (
                <button
                  onClick={openExtensionFolder}
                  style={{ ...btnGhost, width: '100%', justifyContent: 'center', marginBottom: '8px' }}
                >
                  <FolderOpen size={14} />
                  Open Extension Folder
                  <span style={{ fontSize: '10px', color: 'var(--text-tertiary)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    ({extPath})
                  </span>
                </button>
              )}

              {!isTauri && (
                <div style={{
                  padding: '10px 12px', borderRadius: '8px',
                  background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--accent-strong)', fontSize: '12px',
                  display: 'flex', alignItems: 'center', gap: '8px',
                }}>
                  <AlertCircle size={14} />
                  Running in browser mode — use the extension folder from your Smriti installation.
                </div>
              )}

              <div style={{
                marginTop: '14px',
                padding: '12px',
                borderRadius: '8px',
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-subtle)',
              }}>
                <h4 style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
                  Features
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {[
                    'Universal page capture (any website)',
                    'X/Twitter auto-save for bookmarks and posts',
                    'Gmail one-tap "Remember this" button',
                    'Works with Chrome and Edge',
                  ].map((feature) => (
                    <div key={feature} style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      fontSize: '12px', color: 'var(--text-secondary)',
                    }}>
                      <Check size={12} color="var(--success)" />
                      {feature}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
