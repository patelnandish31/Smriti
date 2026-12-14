import React from 'react';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  disabled = false,
  label
}) => {
  return (
    <label style={{ 
      display: 'inline-flex', 
      alignItems: 'center', 
      gap: '8px',
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1
    }}>
      <div style={{
        position: 'relative',
        width: '36px',
        height: '20px',
        backgroundColor: checked ? 'var(--accent)' : 'var(--surface-secondary)',
        border: `1px solid ${checked ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: '99px',
        transition: 'background-color 0.2s ease, border-color 0.2s ease',
      }}>
        <div style={{
          position: 'absolute',
          top: '1px',
          left: checked ? '17px' : '1px',
          width: '16px',
          height: '16px',
          backgroundColor: '#fff',
          borderRadius: '50%',
          boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
          transition: 'left 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        }} />
      </div>
      {label && <span style={{ fontSize: '13px', color: 'var(--text-primary)' }}>{label}</span>}
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        style={{ display: 'none' }}
      />
    </label>
  );
};
