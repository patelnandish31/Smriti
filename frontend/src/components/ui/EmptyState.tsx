import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ 
  icon, 
  title, 
  description, 
  action 
}) => {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '48px 24px',
      textAlign: 'center',
      height: '100%',
      minHeight: '200px'
    }}>
      {icon && (
        <div style={{ 
          color: 'var(--text-tertiary)', 
          marginBottom: '16px',
          background: 'var(--surface-secondary)',
          padding: '16px',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          {icon}
        </div>
      )}
      <h3 style={{ 
        fontSize: '15px', 
        fontWeight: 600, 
        color: 'var(--text-primary)',
        margin: '0 0 8px 0' 
      }}>
        {title}
      </h3>
      {description && (
        <p style={{ 
          fontSize: '13px', 
          color: 'var(--text-secondary)', 
          maxWidth: '300px',
          margin: '0 0 24px 0',
          lineHeight: 1.5
        }}>
          {description}
        </p>
      )}
      {action && <div>{action}</div>}
    </div>
  );
};
