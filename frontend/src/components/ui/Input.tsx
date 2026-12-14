import React, { InputHTMLAttributes, forwardRef } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({
  className,
  style,
  icon,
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
          alignItems: 'center'
        }}>
          {icon}
        </span>
      )}
      <input
        ref={ref}
        style={{
          width: '100%',
          padding: icon ? '8px 12px 8px 36px' : '8px 12px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--text-primary)',
          fontSize: '13px',
          outline: 'none',
          transition: 'border-color 0.15s ease',
          fontFamily: 'inherit',
          ...style
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--border-focus)' }}
        onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border)' }}
        className={className}
        {...props}
      />
    </div>
  );
});

Input.displayName = 'Input';
