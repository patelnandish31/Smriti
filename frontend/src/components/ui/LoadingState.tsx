import React from 'react';

export interface LoadingStateProps {
  message?: string;
  fullHeight?: boolean;
}

export const LoadingState: React.FC<LoadingStateProps> = ({ 
  message = 'Loading...',
  fullHeight = true 
}) => {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: fullHeight ? '100%' : 'auto',
      minHeight: fullHeight ? '200px' : 'auto',
      padding: '24px',
      color: 'var(--text-tertiary)'
    }}>
      <div className="spin" style={{
        width: '24px',
        height: '24px',
        border: '2px solid var(--border)',
        borderTopColor: 'var(--accent)',
        borderRadius: '50%',
        marginBottom: message ? '12px' : '0'
      }} />
      {message && (
        <span style={{ fontSize: '13px', fontWeight: 500 }}>
          {message}
        </span>
      )}
    </div>
  );
};
