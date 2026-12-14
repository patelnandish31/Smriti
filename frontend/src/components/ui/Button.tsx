import React, { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  className,
  style,
  ...props
}) => {
  const getStyles = () => {
    const base: React.CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      border: 'none',
      borderRadius: 'var(--radius-sm)',
      fontWeight: 500,
      cursor: 'pointer',
      transition: 'background 0.15s ease, border-color 0.15s ease, color 0.15s ease',
      fontFamily: 'inherit',
    };

    const sizes: Record<string, React.CSSProperties> = {
      sm: { padding: '6px 12px', fontSize: '12px' },
      md: { padding: '8px 16px', fontSize: '13px' },
      lg: { padding: '12px 24px', fontSize: '14px', borderRadius: 'var(--radius-md)' },
      icon: { padding: '6px', width: '28px', height: '28px', borderRadius: 'var(--radius-sm)' },
    };

    const variants: Record<string, React.CSSProperties> = {
      primary: {
        background: 'var(--accent)',
        color: 'var(--on-accent)',
        border: '1px solid var(--accent)',
      },
      secondary: {
        background: 'var(--surface-secondary)',
        color: 'var(--text-primary)',
        border: '1px solid var(--border)',
      },
      ghost: {
        background: 'transparent',
        color: 'var(--text-secondary)',
        border: '1px solid transparent',
      },
      danger: {
        background: 'transparent',
        color: 'var(--error)',
        border: '1px solid transparent',
      }
    };

    return { ...base, ...sizes[size], ...variants[variant], ...style };
  };

  return (
    <button style={getStyles()} className={className} {...props}>
      {icon && <span style={{ display: 'flex', alignItems: 'center' }}>{icon}</span>}
      {children}
    </button>
  );
};
