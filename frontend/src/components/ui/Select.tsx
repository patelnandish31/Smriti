import React, { SelectHTMLAttributes, forwardRef } from 'react';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  icon?: React.ReactNode;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({
  className,
  style,
  icon,
  children,
  ...props
}, ref) => {
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%' }}>
      {icon && (
        <span style={{
          position: 'absolute',
          left: '12px',
          color: 'var(--text-tertiary)',
          display: 'flex',
          alignItems: 'center',
          pointerEvents: 'none'
        }}>
          {icon}
        </span>
      )}
      <select
        ref={ref}
        style={{
          width: '100%',
          padding: icon ? '8px 32px 8px 36px' : '8px 32px 8px 12px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--text-primary)',
          fontSize: '13px',
          outline: 'none',
          appearance: 'none',
          transition: 'border-color 0.15s ease',
          fontFamily: 'inherit',
          cursor: 'pointer',
          ...style
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--border-focus)' }}
        onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border)' }}
        className={className}
        {...props}
      >
        {children}
      </select>
      <div style={{
        position: 'absolute',
        right: '12px',
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        color: 'var(--text-tertiary)'
      }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </div>
    </div>
  );
});

Select.displayName = 'Select';
