import React, { useEffect, useState } from 'react';
import {
  Flower,
  KeyRound,
  Bot,
  Puzzle,
  Check,
  ChevronRight,
  Loader2,
  ExternalLink,
  FolderOpen,
  Sparkles,
  X,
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
  background: 'var(--glass-bg)',
  border: '1px solid var(--glass-border)',
  borderRadius: '20px',
  boxShadow: 'var(--glass-shadow)',
  backdropFilter: 'blur(32px) saturate(180%)',
  WebkitBackdropFilter: 'blur(32px) saturate(180%)',
  width: '100%',
  maxWidth: '520px',
  maxHeight: '90vh',
  overflowY: 'auto',
  padding: '28px',
};

const primaryBtn = (disabled: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
  width: '100%',
  padding: '11px 18px',
  borderRadius: '9999px',
  border: 'none',
  background: disabled ? 'var(--border-subtle)' : 'var(--accent-solid)',
  color: disabled ? 'var(--text-tertiary)' : 'var(--on-accent)',
  fontSize: '13.5px',
  fontWeight: 600,
  cursor: disabled ? 'not-allowed' : 'pointer',
  fontFamily: 'inherit',
});

const ghostBtn: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
  width: '100%',
  padding: '10px 18px',
  borderRadius: '9px',
  border: '1px solid var(--border-subtle)',
  background: 'transparent',
  color: 'var(--text-secondary)',
  fontSize: '13px',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const StepDot: React.FC<{ index: number; current: number }> = ({ index, current }) => (
  <span
    style={{
      width: 7, height: 7, borderRadius: '50%',
      background: index === current ? 'var(--accent)' : index < current ? 'var(--success)' : 'var(--border-subtle)',
      transition: 'background 0.2s ease',
    }}
  />
);

export const SetupWizard: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [step, setStep] = useState(0);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [keyState, setKeyState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [keyError, setKeyError] = useState('');
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [agentResults, setAgentResults] = useState<ConfigureResult[] | null>(null);
  const [agentsBusy, setAgentsBusy] = useState(false);
  const [extPath, setExtPath] = useState<string | null>(null);

  // Pre-check any agent that isn't configured yet
  useEffect(() => {
    if (step !== 2 || agents.length) return;
    fetch(`${API_BASE}/api/setup/agents`)
      .then((r) => r.json())
      .then((d) => {
        const list: AgentInfo[] = d.agents || [];
        setAgents(list);
        setSelected(new Set(list.filter((a) => a.installed && !a.configured).map((a) => a.id)));
      })
      .catch(() => setAgents([]));
  }, [step, agents.length]);

  useEffect(() => {
    if (step !== 3 || !isTauri || extPath) return;
    (window as any).__TAURI_INTERNALS__.invoke('extension_path')
      .then(setExtPath)
      .catch(() => setExtPath(null));
  }, [step, extPath]);

  useEffect(() => {
    if (step !== 3 || isTauri || extPath) return;
    fetch(`${API_BASE}/api/extension/path`)
      .then((r) => r.json())
      .then((data) => {
        setExtPath(data.exists ? data.path : null);
      })
      .catch(() => setExtPath(null));
  }, [step, extPath]);

  const saveKey = async () => {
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
      try {
        await fetch(`${API_BASE}/api/setup/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: 'api_key' }),
        });
      } catch {}
      setKeyState('idle');
      setStep(2);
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

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 10000,
        background: 'var(--bg)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', padding: '20px',
        overflow: 'hidden',
      }}
    >
      {/* Setup backdrop: always the light home image, any theme */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 0,
          background: "url('/light-home-bg.png') 50% 60% / cover no-repeat",
          opacity: 0.55,
          filter: 'blur(4px) saturate(1.35)',
          pointerEvents: 'none',
        }}
      />
      <div style={{ ...cardStyle, position: 'relative', zIndex: 1 }} className="anim-fade-in">
        {/* step dots */}
        <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '20px' }}>
          {[0, 1, 2, 3].map((i) => <StepDot key={i} index={i} current={step} />)}
        </div>

        {/* ── Welcome ── */}
        {step === 0 && (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
            <img src="/blue_logo_png.png" alt="" style={{ width: 64, height: 64, borderRadius: 16 }} />
            <h1 className="brand-mark" style={{ fontSize: '32px', color: 'var(--text-primary)' }}>
              Welcome to Smriti
            </h1>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '380px' }}>
              Your second brain. Smriti remembers everything you read, post and save —
              and hands that memory to your AI agents.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', textAlign: 'left', margin: '6px 0 10px', width: '100%' }}>
              {[
                { icon: Sparkles, text: 'Auto-summarizes & tags every page you save' },
                { icon: Bot, text: 'Wires itself into Claude, Cursor, VS Code & more' },
                { icon: Puzzle, text: 'One browser extension captures it all' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 12px', background: 'var(--bg-inset)', borderRadius: '9px', border: '1px solid var(--border-subtle)' }}>
                  <Icon size={15} color="var(--accent-strong)" style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>{text}</span>
                </div>
              ))}
            </div>
            <button onClick={() => setStep(1)} style={primaryBtn(false)}>
              Get started <ChevronRight size={15} />
            </button>
            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
              Everything stays on your machine — no account, no cloud.
            </span>
          </div>
        )}

        {/* ── API key ── */}
        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--accent-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-strong)' }}>
                <KeyRound size={17} />
              </div>
              <div>
                <h2 style={{ fontSize: '17px', color: 'var(--text-primary)' }}>Connect your free LLM key</h2>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Smriti uses Groq's free tier to summarize and tag memories.
                </p>
              </div>
            </div>

            <button
              onClick={() => openExternal('https://console.groq.com/home')}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
                background: 'var(--accent-soft)', border: '1px solid var(--accent-border)',
                borderRadius: '9px', color: 'var(--accent-strong)', fontSize: '12.5px',
                fontWeight: 500, cursor: 'pointer', width: '100%',
                fontFamily: 'inherit', textAlign: 'left',
              }}
            >
              <ExternalLink size={14} />
              Get a free API key at console.groq.com — takes 30 seconds
            </button>

            <div style={{ position: 'relative' }}>
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="gsk_..."
                autoFocus
                style={{
                  width: '100%', padding: '12px 60px 12px 14px',
                  background: 'var(--bg-input)', border: '1px solid var(--border-hover)',
                  borderRadius: '9px', color: 'var(--text-primary)', fontSize: '13.5px',
                  outline: 'none', fontFamily: 'var(--font-mono)',
                }}
              />
              <button
                onClick={() => setShowKey((s) => !s)}
                style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'transparent', border: 'none', color: 'var(--text-tertiary)',
                  fontSize: '11px', cursor: 'pointer', fontWeight: 600,
                }}
              >
                {showKey ? 'HIDE' : 'SHOW'}
              </button>
            </div>

            {keyState === 'error' && (
              <div style={{ padding: '9px 12px', borderRadius: '8px', background: 'color-mix(in srgb, var(--danger) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)', color: 'var(--danger)', fontSize: '12px' }}>
                {keyError}
              </div>
            )}

            <button
              onClick={saveKey}
              disabled={!apiKey.trim() || keyState === 'saving'}
              style={primaryBtn(!apiKey.trim() || keyState === 'saving')}
            >
              {keyState === 'saving' ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
              {keyState === 'saving' ? 'Validating…' : 'Validate & save'}
            </button>
            <button onClick={() => setStep(2)} style={ghostBtn}>
              Skip for now (summaries will be basic)
            </button>
          </div>
        )}

        {/* ── Agents ── */}
        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--accent-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-strong)' }}>
                <Bot size={17} />
              </div>
              <div>
                <h2 style={{ fontSize: '17px', color: 'var(--text-primary)' }}>Give your agents memory</h2>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Smriti found these AI agents on your machine. Pick the ones that should get access.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {agents.length === 0 && (
                <p style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', padding: '8px 4px' }}>
                  No known agents detected — you can wire one up later from MCP_SETUP.md.
                </p>
              )}
              {agents.map((agent) => {
                const checked = selected.has(agent.id);
                return (
                  <label
                    key={agent.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '10px',
                      padding: '10px 12px', borderRadius: '9px', cursor: agent.installed ? 'pointer' : 'default',
                      background: checked ? 'var(--accent-soft)' : 'var(--bg-inset)',
                      border: `1px solid ${checked ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                      opacity: agent.installed ? 1 : 0.45,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <input
                      type="checkbox"
                      disabled={!agent.installed}
                      checked={checked}
                      onChange={() => toggleAgent(agent.id)}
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
                    </div>
                  </label>
                );
              })}
            </div>

            {agentResults && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
                {agentResults.map((r) => (
                  <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: '7px', color: r.ok ? 'var(--success)' : 'var(--danger)' }}>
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
              style={primaryBtn(agentsBusy || selected.size === 0)}
            >
              {agentsBusy ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
              {agentsBusy ? 'Configuring…' : `Connect ${selected.size || ''} agent${selected.size === 1 ? '' : 's'}`}
            </button>
            <button onClick={() => setStep(3)} style={ghostBtn}>
              {agentResults ? 'Next' : 'Skip — I\'ll do this later'}
            </button>
          </div>
        )}

        {/* ── Extension ── */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--accent-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-strong)' }}>
                <Puzzle size={17} />
              </div>
              <div>
                <h2 style={{ fontSize: '17px', color: 'var(--text-primary)' }}>Install the browser extension</h2>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  The extension captures pages, bookmarks and posts into Smriti.
                </p>
              </div>
            </div>

            <ol style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '4px', listStyle: 'none' }}>
              {[
                'Open chrome://extensions in Chrome or Edge',
                'Turn on "Developer mode" (top-right toggle)',
                'Click "Load unpacked" and pick the smriti/extension folder',
              ].map((text, i) => (
                <li key={text} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                  <span style={{
                    width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
                    background: 'var(--accent-soft)', color: 'var(--accent-strong)',
                    fontSize: '10.5px', fontWeight: 700, display: 'flex',
                    alignItems: 'center', justifyContent: 'center', marginTop: 1,
                  }}>{i + 1}</span>
                  <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{text}</span>
                </li>
              ))}
            </ol>

            {isTauri && (
              <button onClick={openExtensionFolder} style={ghostBtn}>
                <FolderOpen size={14} />
                Open the extension folder
                {extPath && (
                  <span style={{ fontSize: '10px', color: 'var(--text-tertiary)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    ({extPath})
                  </span>
                )}
              </button>
            )}

            <button onClick={async () => { try { await fetch(`${API_BASE}/api/setup/complete`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step: 'extension' }) }); } catch {} onDone(); setTimeout(() => window.location.reload(), 0); }} style={primaryBtn(false)}>
              <Flower size={15} />
              Enter Smriti
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
