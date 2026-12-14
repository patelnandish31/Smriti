import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'error' | 'outline';
  style?: React.CSSProperties;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  style,
  className
}) => {
  const getStyles = (): React.CSSProperties => {
    const base: React.CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      padding: '2px 8px',
      borderRadius: 'var(--radius-sm)',
      fontSize: '11px',
      fontWeight: 500,
      lineHeight: 1.5,
    };

    const variants: Record<string, React.CSSProperties> = {
      default: {
        background: 'var(--surface-secondary)',
        color: 'var(--text-secondary)',
        border: '1px solid var(--border)',
      },
      success: {
        background: 'rgba(22, 163, 74, 0.1)',
        color: 'var(--success)',
        border: '1px solid rgba(22, 163, 74, 0.2)',
      },
      warning: {
        background: 'rgba(217, 119, 6, 0.1)',
        color: 'var(--warning)',
        border: '1px solid rgba(217, 119, 6, 0.2)',
      },
      error: {
        background: 'rgba(220, 38, 38, 0.1)',
        color: 'var(--error)',
        border: '1px solid rgba(220, 38, 38, 0.2)',
      },
      outline: {
        background: 'transparent',
        color: 'var(--text-secondary)',
        border: '1px solid var(--border)',
      }
    };

    return { ...base, ...variants[variant], ...style };
  };

  return (
    <span style={getStyles()} className={className}>
      {children}
    </span>
  );
};
