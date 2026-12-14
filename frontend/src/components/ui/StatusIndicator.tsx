import React from 'react';

export interface StatusIndicatorProps {
  status: 'online' | 'offline' | 'warning' | 'syncing';
  label?: string;
  size?: 'sm' | 'md';
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({ 
  status, 
  label,
  size = 'md' 
}) => {
  const getStatusColor = () => {
    switch (status) {
      case 'online': return 'var(--success)';
      case 'warning': return 'var(--warning)';
      case 'offline': return 'var(--error)';
      case 'syncing': return 'var(--accent)';
      default: return 'var(--text-tertiary)';
    }
  };

  const dotSize = size === 'sm' ? 6 : 8;
  const fontSize = size === 'sm' ? '11px' : '13px';

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <div style={{
        width: dotSize,
        height: dotSize,
        borderRadius: '50%',
        backgroundColor: getStatusColor(),
        boxShadow: status === 'syncing' ? `0 0 0 2px var(--accent-soft)` : 'none',
        animation: status === 'syncing' ? 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' : 'none',
      }} />
      {label && <span style={{ fontSize, color: 'var(--text-secondary)' }}>{label}</span>}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: .5; }
        }
      `}</style>
    </div>
  );
};
