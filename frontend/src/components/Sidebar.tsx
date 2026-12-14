import React from 'react';
import { Home, Clock, Folder, Network, Workflow, Activity, LineChart, Settings, Search, Sun, Moon, CheckCircle2, AlertCircle } from 'lucide-react';

export type ActiveTab = 'home' | 'timeline' | 'knowledge' | 'graph' | 'connections' | 'activity' | 'insights' | 'settings';

interface SetupProgress {
  completed_count: number;
  total: number;
  progress: number;
  is_complete: boolean;
}

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isConnected: boolean;
  totalMemories?: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSpotlight: () => void;
  setupProgress?: SetupProgress | null;
  onOpenSetup?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isConnected,
  theme,
  onToggleTheme,
  onOpenSpotlight,
  setupProgress,
  onOpenSetup,
}) => {
  const mainNav = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'timeline', label: 'Timeline', icon: Clock },
    { id: 'knowledge', label: 'Knowledge', icon: Folder },
    { id: 'graph', label: 'Graph', icon: Network },
  ];

  const secondaryNav = [
    { id: 'connections', label: 'Connections', icon: Workflow },
    { id: 'activity', label: 'Activity', icon: Activity },
    { id: 'insights', label: 'Insights', icon: LineChart },
  ];

  const isDark = theme === 'dark';

  const NavButton = ({ item }: { item: { id: string; label: string; icon: any } }) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        onClick={() => setActiveTab(item.id as ActiveTab)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          width: '100%',
          padding: '7px 12px',
          borderRadius: 'var(--radius-sm)',
          border: 'none',
          background: isActive
            ? (isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.88)')
            : 'transparent',
          backdropFilter: isActive ? 'blur(10px)' : 'none',
          WebkitBackdropFilter: isActive ? 'blur(10px)' : 'none',
          color: isActive ? 'var(--text-primary)' : (isDark ? '#e2e8f0' : '#334155'),
          fontSize: '13px',
          fontWeight: isActive ? 600 : 500,
          cursor: 'pointer',
          textAlign: 'left',
          transition: 'all 0.15s ease',
          boxShadow: isActive ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
          marginBottom: '2px',
        }}
        onMouseEnter={(e) => {
          if (!isActive) {
            e.currentTarget.style.background = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.65)';
            e.currentTarget.style.backdropFilter = 'blur(6px)';
          }
        }}
        onMouseLeave={(e) => {
          if (!isActive) {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.backdropFilter = 'none';
          }
        }}
      >
        <Icon size={16} color={isActive ? 'var(--accent)' : (isDark ? '#94a3b8' : '#64748b')} style={{ flexShrink: 0 }} />
        <span>{item.label}</span>
      </button>
    );
  };

  const Divider = () => (
    <div style={{ height: '1px', background: 'var(--border)', margin: '10px 12px', opacity: 0.5 }} />
  );

  return (
    <aside
      style={{
        width: '240px',
        height: '100%',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        padding: '16px 12px',
        position: 'relative',
        background: isDark ? '#080d16' : '#eef2f6',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-card)',
        overflow: 'hidden',
      }}
    >
      {/* Full Visibility Scenic Background Layer */}
      <div
        className="sidebar-scenic-bg"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          backgroundImage: isDark ? "url('/dark-sidebar-bg.png')" : "url('/light-sidebar-bg.png')",
          backgroundPosition: 'bottom center',
          backgroundSize: 'cover',
          backgroundRepeat: 'no-repeat',
        }}
      >
        {/* Light gradient only at top for search/brand readability without white-tone washing out artwork */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: isDark
              ? 'linear-gradient(to bottom, rgba(8, 13, 22, 0.85) 0%, rgba(8, 13, 22, 0.5) 20%, transparent 55%)'
              : 'linear-gradient(to bottom, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0.45) 20%, transparent 55%)',
          }}
        />
      </div>

      {/* Content Wrapper */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        
        {/* Brand Header (Window Drag Region) */}
        <div 
          data-tauri-drag-region 
          onMouseDown={() => {
            if ('__TAURI_INTERNALS__' in window) {
              try {
                (window as any).__TAURI_INTERNALS__.invoke('start_drag');
              } catch {}
            }
          }}
          style={{ padding: '0 8px 16px', flexShrink: 0, userSelect: 'none', cursor: 'grab' }}
        >
          <div data-tauri-drag-region style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img
              src="/blue_logo_png.png"
              alt="Smriti Logo"
              data-tauri-drag-region
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                objectFit: 'contain',
                flexShrink: 0,
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.12)',
              }}
            />
            <div data-tauri-drag-region style={{ display: 'flex', flexDirection: 'column' }}>
              <span data-tauri-drag-region style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                Smriti
              </span>
              <span data-tauri-drag-region style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500, lineHeight: 1.2 }}>
                स्मृति · memory
              </span>
            </div>
          </div>
        </div>

        {/* Search trigger */}
        <button
          onClick={onOpenSpotlight}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 12px',
            marginBottom: '14px',
            background: isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.9)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-secondary)',
            fontSize: '13px',
            cursor: 'pointer',
            width: '100%',
            transition: 'all 0.15s ease',
            boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--border-focus)' }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)' }}
        >
          <Search size={14} color="var(--text-secondary)" />
          <span style={{ flex: 1, textAlign: 'left', color: 'var(--text-secondary)', fontWeight: 450 }}>Search memories...</span>
          <kbd style={{
            fontSize: '11px',
            fontFamily: 'var(--font-mono)',
            color: 'var(--text-tertiary)'
          }}>
            ⌘K
          </kbd>
        </button>

        {/* Navigation Items */}
        <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingRight: '2px' }}>
          {mainNav.map((item) => <NavButton key={item.id} item={item} />)}
          
          <Divider />
          
          {secondaryNav.map((item) => <NavButton key={item.id} item={item} />)}
          
          <Divider />

          <NavButton item={{ id: 'settings', label: 'Settings', icon: Settings }} />
        </nav>

        {/* Bottom Area — High-contrast Frosted Pill Container for Connectivity & Theme Toggle */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0, marginTop: '12px' }}>
          
          {/* Setup Progress if incomplete */}
          {setupProgress && !setupProgress.is_complete && (
            <div
              onClick={() => { setActiveTab('settings'); onOpenSetup?.(); }}
              style={{
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                background: isDark ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.92)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: '1px solid var(--border)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
              }}
            >
              <AlertCircle size={15} color="var(--warning)" />
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-primary)' }}>Setup Incomplete</span>
                <span style={{ fontSize: '10.5px', color: 'var(--text-secondary)' }}>
                  {setupProgress.completed_count} of {setupProgress.total} steps done
                </span>
              </div>
            </div>
          )}

          {/* Connected Status & Theme Switcher Pill Card (Glassmorphism Finish) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)',
              background: isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.45)',
              backdropFilter: 'blur(16px) saturate(180%)',
              WebkitBackdropFilter: 'blur(16px) saturate(180%)',
              border: isDark ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid rgba(255, 255, 255, 0.65)',
              boxShadow: isDark
                ? '0 4px 16px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12)'
                : '0 4px 16px rgba(0, 0, 0, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.8)',
            }}
          >
            {/* Connected Indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: isConnected ? '#16a34a' : '#dc2626',
                  boxShadow: isConnected
                    ? '0 0 8px rgba(22, 163, 74, 0.8)'
                    : '0 0 8px rgba(220, 38, 38, 0.8)',
                }}
              />
              <span style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: 600 }}>
                {isConnected ? 'Connected' : 'Offline'}
              </span>
            </div>

            {/* Theme Toggle Button (Glass Mini-Pill) */}
            <button
              onClick={onToggleTheme}
              title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 9px',
                borderRadius: 'var(--radius-sm)',
                background: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.65)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                border: isDark ? '1px solid rgba(255, 255, 255, 0.2)' : '1px solid rgba(255, 255, 255, 0.75)',
                color: isDark ? '#facc15' : '#334155',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: 600,
                transition: 'all 0.15s ease',
                boxShadow: isDark ? 'none' : '0 1px 3px rgba(0,0,0,0.05)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.85)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.65)';
              }}
            >
              {isDark ? <Sun size={13} fill="#facc15" color="#facc15" /> : <Moon size={13} fill="#334155" color="#334155" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>

        </div>

      </div>
    </aside>
  );
};
