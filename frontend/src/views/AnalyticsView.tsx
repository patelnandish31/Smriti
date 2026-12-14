import React, { useState, useEffect } from 'react';
import { Database, Cpu, Activity, Zap, BarChart3, RefreshCw } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { LoadingState } from '../components/ui/LoadingState';
import { API_BASE } from '../api';

export const AnalyticsView: React.FC = () => {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/stats`);
      const data = await res.json();
      setStats(data || {});
    } catch {
      setStats(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading) return <LoadingState message="Loading insights…" />;

  const metricCardStyle: React.CSSProperties = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    boxShadow: 'var(--shadow-card)',
  };

  const total = stats?.total_memories ?? stats?.total ?? 0;
  const bySource: Record<string, number> = stats?.by_source ?? {};

  return (
    <div style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px 0', letterSpacing: '-0.02em' }}>
            Insights
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
            Memory growth, source distribution, and system status.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw size={14} className={loading ? 'spin' : ''} />}
          onClick={fetchStats}
        >
          Refresh
        </Button>
      </div>

      {/* Top Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
        <div style={metricCardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>Total Memories</span>
            <Database size={16} color="var(--accent)" />
          </div>
          <span style={{ fontSize: '32px', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            {total.toLocaleString()}
          </span>
          <span style={{ fontSize: '11px', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Zap size={11} /> Indexed & Searchable
          </span>
        </div>

        <div style={metricCardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>AI Engine</span>
            <Cpu size={16} color="var(--text-secondary)" />
          </div>
          <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Groq LLaMA 3.3
          </span>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            Auto-summaries & tagging
          </span>
        </div>

        <div style={metricCardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>Search Mode</span>
            <Activity size={16} color="var(--text-secondary)" />
          </div>
          <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
            FTS5 Full-Text
          </span>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            SQLite fast keyword engine
          </span>
        </div>
      </div>

      {/* Source Distribution */}
      {Object.keys(bySource).length > 0 && (
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px',
          boxShadow: 'var(--shadow-card)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}>
            <BarChart3 size={16} color="var(--text-secondary)" />
            <h3 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
              Distribution by Source
            </h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {Object.entries(bySource)
              .sort((a, b) => (b[1] as number) - (a[1] as number))
              .map(([source, count]: [string, any]) => (
              <div key={source}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 500, textTransform: 'capitalize' }}>
                    {source.replace(/_/g, ' ')}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                    {count.toLocaleString()}
                  </span>
                </div>
                <div style={{ height: '6px', background: 'var(--surface-secondary)', borderRadius: '3px', overflow: 'hidden', border: '1px solid var(--border)' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, (count / total) * 100)}%`,
                      background: 'var(--accent)',
                      borderRadius: '3px',
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
