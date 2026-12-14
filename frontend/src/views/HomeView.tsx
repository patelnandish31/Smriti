import React, { useEffect, useState } from 'react';
import { Database, Network, Activity, Layers, ArrowRight, Zap, RefreshCw } from 'lucide-react';
import { API_BASE } from '../api';
import { Button } from '../components/ui/Button';

interface Stats {
  total: number;
  by_source: Record<string, number>;
}

export const HomeView: React.FC = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [setupStatus, setSetupStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [statsRes, setupRes] = await Promise.all([
        fetch(`${API_BASE}/api/stats`),
        fetch(`${API_BASE}/api/setup/status`)
      ]);
      if (statsRes.ok) setStats(await statsRes.json());
      if (setupRes.ok) setSetupStatus(await setupRes.json());
    } catch (e) {
      console.error('Failed to fetch dashboard data', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const metricCardStyle = {
    background: 'color-mix(in srgb, var(--surface) 85%, transparent)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-lg)',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '12px',
    boxShadow: 'var(--shadow-card)',
  };

  return (
    <div style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* Header section */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px 0', letterSpacing: '-0.02em' }}>
            Overview
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
            Your personal AI memory system is active and capturing context.
          </p>
        </div>
        <Button variant="ghost" size="sm" icon={<RefreshCw size={14} className={loading ? "spin" : ""} />} onClick={fetchDashboardData}>
          Refresh
        </Button>
      </div>

      {/* Metrics Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
        {/* Metric 1 */}
        <div style={metricCardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
            <Database size={16} />
            <span style={{ fontSize: '13px', fontWeight: 500 }}>Total Memories</span>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            {stats ? stats.total.toLocaleString() : '---'}
          </div>
        </div>

        {/* Metric 2 */}
        <div style={metricCardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
            <Layers size={16} />
            <span style={{ fontSize: '13px', fontWeight: 500 }}>Connected Sources</span>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            {stats ? Object.keys(stats.by_source).length : '-'}
          </div>
        </div>

        {/* Metric 3 */}
        <div style={metricCardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
            <Network size={16} />
            <span style={{ fontSize: '13px', fontWeight: 500 }}>System Status</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: 'auto', marginBottom: '6px' }}>
            <div style={{ 
              width: '8px', 
              height: '8px', 
              borderRadius: '50%', 
              background: setupStatus?.is_complete ? 'var(--success)' : 'var(--warning)',
              boxShadow: setupStatus?.is_complete ? '0 0 8px rgba(22, 163, 74, 0.4)' : 'none'
            }} />
            <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {setupStatus?.is_complete ? 'Fully Operational' : 'Setup Incomplete'}
            </span>
          </div>
        </div>
      </div>

      {/* Breakdowns & Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
        {/* Source Breakdown */}
        <div style={{
          background: 'color-mix(in srgb, var(--surface) 85%, transparent)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px',
          boxShadow: 'var(--shadow-card)',
        }}>
          <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 16px 0' }}>Memories by Source</h3>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {stats && Object.entries(stats.by_source).length > 0 ? (
              Object.entries(stats.by_source)
                .sort((a, b) => b[1] - a[1])
                .map(([source, count]) => (
                <div key={source} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ padding: '6px', background: 'var(--surface-secondary)', borderRadius: '6px', color: 'var(--text-tertiary)' }}>
                      <Activity size={14} />
                    </div>
                    <span style={{ fontSize: '13px', color: 'var(--text-primary)', textTransform: 'capitalize' }}>
                      {source.replace('_', ' ')}
                    </span>
                  </div>
                  <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {count.toLocaleString()}
                  </span>
                </div>
              ))
            ) : (
              <div style={{ fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center', padding: '24px 0' }}>
                No memory sources yet.
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div style={{
          background: 'color-mix(in srgb, var(--surface) 85%, transparent)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px',
          boxShadow: 'var(--shadow-card)',
        }}>
          <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 16px 0' }}>Quick Actions</h3>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Button variant="secondary" style={{ justifyContent: 'flex-start', padding: '12px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Zap size={16} color="var(--accent)" />
                  <span style={{ fontSize: '14px', fontWeight: 500 }}>Open Global Spotlight</span>
                </div>
                <kbd style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-tertiary)' }}>⌘K</kbd>
              </div>
            </Button>
            
            <Button variant="secondary" style={{ justifyContent: 'flex-start', padding: '12px 16px' }} onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Database size={16} color="var(--text-secondary)" />
                  <span style={{ fontSize: '14px', fontWeight: 500 }}>Explore Timeline</span>
                </div>
                <ArrowRight size={14} color="var(--text-tertiary)" />
              </div>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
