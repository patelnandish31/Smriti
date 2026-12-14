import React, { useState } from 'react';
import { SquirrelIcon } from './SquirrelIcon';

export type SquirrelState = 'idle' | 'typing' | 'peeking' | 'processing' | 'saved' | 'error';

interface MascotWidgetProps {
  state: SquirrelState;
  onClick?: () => void;
  compact?: boolean;
}

export const MascotWidget: React.FC<MascotWidgetProps> = ({ state, onClick, compact = false }) => {
  const [imageLoaded, setImageLoaded] = useState(true);

  const getImagePath = () => {
    switch (state) {
      case 'typing':
        return '/squirrel_typing.png';
      case 'peeking':
      case 'processing':
      case 'saved':
        return '/squirrel_peeking.png';
      case 'idle':
      default:
        return '/squirrel_sleeping.png';
    }
  };

  const getStatusLabel = () => {
    switch (state) {
      case 'typing': return 'Indexing typing...';
      case 'peeking': return 'Peeking at memories';
      case 'processing': return 'Summarizing...';
      case 'saved': return 'Memory Cached! 🌰';
      case 'error': return 'Server offline';
      default: return 'Smriti Vault Active';
    }
  };

  return (
    <div 
      className={`mascot-container ${compact ? 'compact' : ''}`}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: compact ? '4px 8px' : '8px 14px',
        background: 'var(--bg-input)',
        border: '1px solid var(--border-hover)',
        borderRadius: '24px',
        cursor: onClick ? 'pointer' : 'default',
        backdropFilter: 'blur(12px)',
        transition: 'all 0.25s ease'
      }}
    >
      <div 
        className={`mascot-image-wrapper ${state === 'typing' ? 'mascot-typing' : 'mascot-float'}`}
        style={{
          width: compact ? '28px' : '38px',
          height: compact ? '28px' : '38px',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <img
          src={getImagePath()}
          alt={`Smriti mascot ${state}`}
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageLoaded(false)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.3))'
          }}
        />
        {!imageLoaded && <SquirrelIcon size={24} style={{ color: '#f59e0b' }} />}
      </div>

      {!compact && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Smriti Companion
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span 
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: state === 'error' ? 'var(--danger)' : state === 'typing' || state === 'processing' ? 'var(--warn)' : 'var(--success)'
              }}
            />
            {getStatusLabel()}
          </span>
        </div>
      )}
    </div>
  );
};
