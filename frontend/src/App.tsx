import React, { useState, useEffect } from 'react';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { Header } from './components/Header';
import { SpotlightModal } from './components/SpotlightModal';
import { SetupWizard } from './components/SetupWizard';
import { HomeView } from './views/HomeView';
import { TimelineView } from './views/TimelineView';
import { VaultView } from './views/VaultView';
import { GraphView } from './views/GraphView';
import { AnalyticsView } from './views/AnalyticsView';
import { SettingsView } from './views/SettingsView';
import { ConnectionsView } from './views/ConnectionsView';
import { X, Calendar, Tag as TagIcon, Copy, Trash2, Globe, FileText, AlertCircle, CheckCircle2, Settings, Activity } from 'lucide-react';
import { EmptyState } from './components/ui/EmptyState';
import { API_BASE } from './api';
import './App.css';

interface SetupStep {
  id: string;
  label: string;
  description: string;
  completed: boolean;
  dismissed: boolean;
  dismissed_at?: string;
  completed_at?: string;
}

interface SetupStatus {
  steps: SetupStep[];
  completed_count: number;
  total: number;
  is_complete: boolean;
  progress: number;
  has_api_key: boolean;
  has_embedding: boolean;
  configured_agents: number;
  agents_detected: number;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [totalMemories, setTotalMemories] = useState(0);
  const [activeFilterTag, setActiveFilterTag] = useState<string | null>(null);
  const [selectedMemory, setSelectedMemory] = useState<any | null>(null);
  // null = still probing the backend; true = first-run wizard
  const [setupNeeded, setSetupNeeded] = useState<boolean | null>(null);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [showSetupBanner, setShowSetupBanner] = useState(false);
  const [collapsedBanner, setCollapsedBanner] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    (localStorage.getItem('smriti-theme') as 'light' | 'dark') || 'light'
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('smriti-theme', theme);
  }, [theme]);

  useEffect(() => {
    checkConnection();
    const interval = setInterval(checkConnection, 10000);
    return () => clearInterval(interval);
  }, []);

  // First-run detection: the desktop sidecar takes a few seconds to boot,
  // so probe a handful of times before deciding the wizard isn't needed.
  useEffect(() => {
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const probe = () => {
      fetch(`${API_BASE}/api/setup/status`)
        .then((r) => r.json())
        .then((s) => {
          setSetupNeeded(!s.has_api_key);
          setSetupStatus(s);
        })
        .catch(() => {
          tries += 1;
          if (tries < 8) timer = setTimeout(probe, 1000);
          else setSetupNeeded(false);
        });
    };
    probe();
    return () => clearTimeout(timer);
  }, []);

  // Periodically refresh setup status to show pending items
  useEffect(() => {
    if (setupNeeded) return;
    const interval = setInterval(() => {
      fetch(`${API_BASE}/api/setup/status`)
        .then((r) => r.json())
        .then((s) => {
          setSetupStatus(s);
          const pendingSteps = s.steps.filter(
            (step: SetupStep) => !step.completed && !step.dismissed
          );
          setShowSetupBanner(pendingSteps.length > 0);
        })
        .catch(() => {});
    }, 30000);
    return () => clearInterval(interval);
  }, [setupNeeded]);

  const checkConnection = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/stats`);
      if (res.ok) {
        const data = await res.json();
        setIsConnected(true);
        setTotalMemories(data.total || data.total_memories || 0);
      } else {
        setIsConnected(false);
      }
    } catch {
      setIsConnected(false);
    }
  };

  const handleFetchMemoryDetails = async (id: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/memory/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedMemory(data);
      }
    } catch {
      setSelectedMemory(null);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    if (!window.confirm('Delete this memory entry?')) return;
    try {
      const res = await fetch(`${API_BASE}/api/memory/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        checkConnection();
        if (selectedMemory?.id === id) setSelectedMemory(null);
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  // First-run: show the setup wizard instead of the app shell.
  if (setupNeeded) {
    return <SetupWizard onDone={() => setSetupNeeded(false)} />;
  }

  // Setup reminder banner
  const incompleteSteps = setupStatus?.steps.filter(
    (s: SetupStep) => !s.completed
  ) || [];
  const dismissedSteps = setupStatus?.steps.filter(
    (s: SetupStep) => s.dismissed && !s.completed
  ) || [];

  const handleCompleteStep = async (stepId: string) => {
    try {
      await fetch(`${API_BASE}/api/setup/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: stepId }),
      });
      const res = await fetch(`${API_BASE}/api/setup/status`);
      const s = await res.json();
      setSetupStatus(s);
      const pending = s.steps.filter((step: SetupStep) => !step.completed && !step.dismissed);
      setShowSetupBanner(pending.length > 0);
    } catch {}
  };

  const handleDismissStep = async (stepId: string) => {
    try {
      await fetch(`${API_BASE}/api/setup/dismiss`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: stepId }),
      });
      const res = await fetch(`${API_BASE}/api/setup/status`);
      const s = await res.json();
      setSetupStatus(s);
      const pending = s.steps.filter((step: SetupStep) => !step.completed && !step.dismissed);
      setShowSetupBanner(pending.length > 0);
    } catch {}
  };

  const handleDismissAll = async () => {
    for (const step of dismissedSteps) {
      try {
        await fetch(`${API_BASE}/api/setup/dismiss`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ step: step.id }),
        });
      } catch {}
    }
    setCollapsedBanner(true);
    const res = await fetch(`${API_BASE}/api/setup/status`);
    const s = await res.json();
    setSetupStatus(s);
  };

  if (showSetupBanner && !collapsedBanner && setupStatus) {
    const pendingSteps = setupStatus.steps.filter((s: SetupStep) => !s.completed && !s.dismissed);
    const dismissedSteps = setupStatus.steps.filter((s: SetupStep) => s.dismissed && !s.completed);
    const hasDismissed = dismissedSteps.length > 0;

    return (
      <div style={{ display: 'flex', gap: '10px', width: '100%', height: '100vh', padding: '10px', overflow: 'hidden' }}>
        {/* Setup Reminder Banner */}
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 9999,
          background: hasDismissed
            ? 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 12%, transparent), color-mix(in srgb, var(--accent) 6%, transparent))'
            : 'linear-gradient(135deg, color-mix(in srgb, var(--danger) 10%, transparent), color-mix(in srgb, var(--danger) 4%, transparent))',
          borderBottom: `1px solid ${hasDismissed ? 'var(--accent-border)' : 'color-mix(in srgb, var(--danger) 25%, transparent)'}`,
          padding: '10px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          backdropFilter: 'blur(12px)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircle size={18} color={hasDismissed ? 'var(--accent-strong)' : 'var(--danger)'} />
            <div>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {hasDismissed
                  ? `${dismissedSteps.length} setup step${dismissedSteps.length > 1 ? 's' : ''} pending`
                  : 'Complete your setup for the best experience'}
              </div>
              {!hasDismissed && pendingSteps.length > 0 && (
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '1px' }}>
                  {pendingSteps.map(s => s.label).join(' · ')}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Pending steps */}
            {pendingSteps.map(step => (
              <button
                key={step.id}
                onClick={() => handleCompleteStep(step.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  border: 'none',
                  background: 'var(--accent-solid)',
                  color: 'var(--on-accent)',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
                title={step.description}
              >
                <CheckCircle2 size={12} />
                {step.label}
              </button>
            ))}

            {/* Dismissed steps */}
            {hasDismissed && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  onClick={() => dismissedSteps.forEach(s => handleCompleteStep(s.id))}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 10px',
                    borderRadius: '9999px',
                    border: '1px solid var(--accent-border)',
                    background: 'var(--accent-soft)',
                    color: 'var(--accent-strong)',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <CheckCircle2 size={12} />
                  Complete {dismissedSteps.length}
                </button>
                <button
                  onClick={handleDismissAll}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '9999px',
                    border: '1px solid var(--border-subtle)',
                    background: 'transparent',
                    color: 'var(--text-tertiary)',
                    fontSize: '11px',
                    cursor: 'pointer',
                  }}
                >
                  Dismiss
                </button>
              </div>
            )}

            <button
              onClick={() => setCollapsedBanner(true)}
              style={{
                width: '24px',
                height: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '50%',
                border: 'none',
                background: 'transparent',
                color: 'var(--text-tertiary)',
                cursor: 'pointer',
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleStartDrag = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (
      target.tagName === 'BUTTON' || target.closest('button') ||
      target.tagName === 'INPUT' || target.closest('input') ||
      target.tagName === 'A' || target.closest('a')
    ) {
      return;
    }
    if ('__TAURI_INTERNALS__' in window) {
      try {
        (window as any).__TAURI_INTERNALS__.invoke('start_drag');
      } catch {}
    }
  };

  return (
    <div 
      data-tauri-drag-region
      onMouseDown={handleStartDrag}
      style={{ display: 'flex', gap: '12px', width: '100%', height: '100vh', padding: '12px', overflow: 'hidden', background: 'var(--bg)', userSelect: 'none' }}
    >
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isConnected={isConnected}
        totalMemories={totalMemories}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenSpotlight={() => setIsSpotlightOpen(true)}
        setupProgress={setupStatus ? {
          completed_count: setupStatus.completed_count,
          total: setupStatus.total,
          progress: setupStatus.progress,
          is_complete: setupStatus.is_complete,
        } : null}
        onOpenSetup={() => setActiveTab('settings')}
      />

      {/* Main Content Area */}
      <div 
        data-tauri-drag-region
        onMouseDown={handleStartDrag}
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          height: '100%',
          overflow: 'hidden'
        }}
      >
        {/* Header Bar */}
        <Header
          title={activeTab}
          onOpenSpotlight={() => setIsSpotlightOpen(true)}
          setupIncomplete={setupStatus ? !setupStatus.is_complete : false}
          onOpenSetup={() => setActiveTab('settings')}
        />

        {/* View Router (Middle Part) */}
        <main style={{
          flex: 1,
          minWidth: 0,
          overflowY: 'auto',
          position: 'relative',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-card)',
        }}>
          {activeTab === 'home' && <div className="env-bg" style={{ borderRadius: 'var(--radius-lg)' }} />}
          
          <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>
            {activeTab === 'home' && <HomeView />}

            {activeTab === 'timeline' && (
              <TimelineView
                activeFilterTag={activeFilterTag}
                clearFilterTag={() => setActiveFilterTag(null)}
                onTagClick={(tag) => {
                  setActiveFilterTag(tag);
                  setActiveTab('timeline');
                }}
                onSelectMemory={handleFetchMemoryDetails}
                onDeleteMemory={handleDeleteMemory}
              />
            )}

            {activeTab === 'knowledge' && (
              <VaultView
                onTagSelect={(tag) => {
                  setActiveFilterTag(tag);
                  setActiveTab('timeline');
                }}
              />
            )}

            {activeTab === 'graph' && (
              <GraphView onSelectMemory={handleFetchMemoryDetails} />
            )}

            {activeTab === 'connections' && <ConnectionsView />}

            {activeTab === 'activity' && (
              <div style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', width: '100%' }}>
                <EmptyState
                  icon={<Activity size={24} />}
                  title="Activity — coming soon"
                  description="A live feed of captures, syncs and agent queries is on the way. Your memories are still being saved in the background."
                />
              </div>
            )}

            {activeTab === 'insights' && <AnalyticsView />}

            {activeTab === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      {/* Global Spotlight Search Modal (Ctrl + K) */}
      <SpotlightModal
        isOpen={isSpotlightOpen}
        onClose={() => setIsSpotlightOpen(false)}
        onMemoryStored={() => {
          checkConnection();
        }}
        onSelectMemory={handleFetchMemoryDetails}
      />

      {/* Full Memory Payload Modal */}
      {selectedMemory && (
        <div
          onClick={() => setSelectedMemory(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'var(--backdrop)',
            backdropFilter: 'blur(16px)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-chrome anim-fade-in"
            style={{
              width: '100%',
              maxWidth: '750px',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              padding: '24px',
              gap: '16px',
              overflow: 'hidden',
              borderRadius: '20px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <div>
                <span className={`source-pill source-${selectedMemory.source?.toLowerCase()}`}>
                  {selectedMemory.source}
                </span>
                <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '8px' }}>
                  {selectedMemory.title || selectedMemory.id}
                </h2>
              </div>
              <button
                onClick={() => setSelectedMemory(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ fontSize: '13px', color: 'var(--accent-strong)', background: 'var(--accent-soft)', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--accent-border)' }}>
              <strong>Summary:</strong> {selectedMemory.summary}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-inset)', borderRadius: '10px', padding: '16px', border: '1px solid var(--border-subtle)' }}>
              <h4 style={{ fontSize: '12px', color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '8px' }}>Raw Payload Content:</h4>
              <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: '13px', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                {selectedMemory.raw_data?.content || JSON.stringify(selectedMemory.raw_data, null, 2)}
              </pre>
            </div>

            {selectedMemory.metadata?.url && (
              <a
                href={selectedMemory.metadata.url}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: 'var(--accent-strong)',
                  fontSize: '13px',
                  textDecoration: 'none'
                }}
              >
                <Globe size={14} /> Open Original Source: {selectedMemory.metadata.url}
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
