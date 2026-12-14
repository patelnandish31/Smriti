import React from 'react';
import { Search, Plus, Command, AlertCircle, Minus, Square, X } from 'lucide-react';
import { Button } from './ui/Button';

const isTauri = '__TAURI_INTERNALS__' in window;

interface HeaderProps {
  title?: string;
  onOpenSpotlight: () => void;
  setupIncomplete?: boolean;
  onOpenSetup?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ 
  title = '', 
  onOpenSpotlight, 
  setupIncomplete, 
  onOpenSetup 
}) => {
  const handleWindowAction = (action: 'minimize_window' | 'maximize_window' | 'close_window') => {
    if (isTauri) {
      try {
        (window as any).__TAURI_INTERNALS__.invoke(action);
      } catch {}
    }
  };

  const handleStartDrag = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'BUTTON' || target.closest('button') || target.tagName === 'INPUT' || target.closest('input') || target.tagName === 'KBD') {
      return;
    }
    if ('__TAURI_INTERNALS__' in window) {
      try {
        (window as any).__TAURI_INTERNALS__.invoke('start_drag');
      } catch {}
    }
  };

  return (
    <header
      data-tauri-drag-region
      onMouseDown={handleStartDrag}
      style={{
        height: '48px',
        padding: '0 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-card)',
        userSelect: 'none',
      }}
    >
      {/* Left: Dedicated Page Title & Window Drag Area (Fills all empty space) */}
      <div 
        data-tauri-drag-region 
        onMouseDown={handleStartDrag}
        style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '12px',
          flex: 1,
          height: '100%',
          cursor: 'grab',
        }}
      >
        <h1 
          data-tauri-drag-region
          style={{ 
            fontSize: '14px', 
            fontWeight: 600, 
            color: 'var(--text-primary)',
            margin: 0,
            textTransform: 'capitalize',
            pointerEvents: 'none'
          }}
        >
          {title}
        </h1>
      </div>

      {/* Right: Search, Actions & Window Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {/* Search Input Trigger */}
        <button
          onClick={onOpenSpotlight}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            width: '220px',
            background: 'var(--surface-secondary)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-tertiary)',
            fontSize: '13px',
            cursor: 'pointer',
            transition: 'border-color 0.15s ease'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--border-focus)' }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)' }}
        >
          <Search size={14} />
          <span style={{ flex: 1, textAlign: 'left' }}>Search memories...</span>
          <kbd
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '2px',
              fontSize: '11px',
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-tertiary)',
            }}
          >
            <Command size={10} /> K
          </kbd>
        </button>

        <div style={{ width: '1px', height: '20px', background: 'var(--border)' }} />

        {/* Capture Action */}
        <Button 
          variant="primary" 
          size="sm" 
          onClick={onOpenSpotlight} 
          icon={<Plus size={14} />}
        >
          Capture
        </Button>

        {/* Setup Notification Indicator */}
        {setupIncomplete && (
          <button
            onClick={onOpenSetup}
            title="Incomplete setup"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              border: '1px solid var(--warning)',
              background: 'var(--surface-secondary)',
              color: 'var(--warning)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}
          >
            <AlertCircle size={15} />
            <span style={{
              position: 'absolute',
              top: '0px',
              right: '0px',
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: 'var(--warning)',
              border: '2px solid var(--surface)',
            }} />
          </button>
        )}

        {/* Custom Window Controls (Minimize, Maximize, Close) */}
        {isTauri && (
          <>
            <div style={{ width: '1px', height: '20px', background: 'var(--border)', marginLeft: '2px' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              <button
                onClick={() => handleWindowAction('minimize_window')}
                title="Minimize"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--surface-secondary)';
                  e.currentTarget.style.color = 'var(--text-primary)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'var(--text-tertiary)';
                }}
              >
                <Minus size={13} />
              </button>

              <button
                onClick={() => handleWindowAction('maximize_window')}
                title="Maximize"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--surface-secondary)';
                  e.currentTarget.style.color = 'var(--text-primary)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'var(--text-tertiary)';
                }}
              >
                <Square size={11} />
              </button>

              <button
                onClick={() => handleWindowAction('close_window')}
                title="Close"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(220, 38, 38, 0.18)';
                  e.currentTarget.style.color = 'var(--error)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'var(--text-tertiary)';
                }}
              >
                <X size={13} />
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
};
