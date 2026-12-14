import React, { useState, useEffect } from 'react';
import { CheckCircle2, XCircle, Plug, Globe2, TerminalSquare, Bot, RefreshCw, ExternalLink, ChevronRight } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { API_BASE } from '../api';

interface AgentInfo {
  id: string;
  name: string;
  config_path: string;
  installed: boolean;
  configured: boolean;
}

interface SetupStatus {
  is_complete: boolean;
  has_api_key: boolean;
  has_embedding: boolean;
  configured_agents: number;
  agents_detected: number;
}

const SourceItem: React.FC<{
  icon: React.ReactNode;
  name: string;
  description: string;
  status: 'connected' | 'available' | 'unavailable';
  href?: string;
}> = ({ icon, name, description, status, href }) => {
  const [hovered, setHovered] = useState(false);

  const statusColors = {
    connected: 'var(--success)',
    available: 'var(--text-tertiary)',
    unavailable: 'var(--error)',
  };

  const statusLabels = {
    connected: 'Connected',
    available: 'Available',
    unavailable: 'Not Installed',
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '14px 16px',
        background: hovered ? 'var(--surface-secondary)' : 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)',
        boxShadow: 'var(--shadow-card)',
        transition: 'background 0.15s ease',
        cursor: href ? 'pointer' : 'default',
      }}
      onClick={() => href && window.open(href, '_blank')}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <div style={{
          width: '36px',
          height: '36px',
          background: 'var(--surface-secondary)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-sm)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)',
          flexShrink: 0,
        }}>
          {icon}
        </div>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>{name}</div>
          <div style={{
            fontSize: '12px',
            color: 'var(--text-tertiary)',
            marginTop: '2px',
            maxWidth: '320px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>{description}</div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            background: statusColors[status],
            boxShadow: status === 'connected' ? `0 0 6px ${statusColors[status]}` : 'none',
          }} />
          <span style={{ fontSize: '12px', color: statusColors[status], fontWeight: 500, whiteSpace: 'nowrap' }}>
            {statusLabels[status]}
          </span>
        </div>
        {href && <ExternalLink size={14} color="var(--text-tertiary)" />}
      </div>
    </div>
  );
};

export const ConnectionsView: React.FC = () => {
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [agentsRes, statusRes] = await Promise.all([
        fetch(`${API_BASE}/api/setup/agents`),
        fetch(`${API_BASE}/api/setup/status`),
      ]);
      if (agentsRes.ok) {
        const d = await agentsRes.json();
        setAgents(d.agents || []);
      }
      if (statusRes.ok) {
        const s = await statusRes.json();
        setSetupStatus(s);
      }
    } catch {
      setAgents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const configuredAgents = agents.filter(a => a.configured);
  const availableAgents = agents.filter(a => a.installed && !a.configured);

  return (
    <div style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '40px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 8px 0', letterSpacing: '-0.02em' }}>
            Connections
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0 }}>
            Manage how Smriti connects to AI agents, browsers, and data sources.
          </p>
        </div>
        <Button variant="secondary" size="sm" icon={<RefreshCw size={14} className={loading ? 'spin' : ''} />} onClick={fetchData}>
          Refresh
        </Button>
      </div>

      {/* AI Agents */}
      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>AI Agents</h3>
          {configuredAgents.length > 0 && (
            <Badge variant="success">{configuredAgents.length} active</Badge>
          )}
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {agents.length === 0 && !loading ? (
            <p style={{ fontSize: '13px', color: 'var(--text-tertiary)', padding: '16px 0' }}>
              No AI agents detected on this machine.
            </p>
          ) : (
            agents.map(agent => (
              <SourceItem
                key={agent.id}
                icon={<Bot size={18} />}
                name={agent.name}
                description={agent.config_path}
                status={agent.configured ? 'connected' : agent.installed ? 'available' : 'unavailable'}
              />
            ))
          )}
        </div>
      </section>

      {/* Browser Extension */}
      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Browser Extension</h3>
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <SourceItem
            icon={<Globe2 size={18} />}
            name="Chrome / Edge Extension"
            description="Captures web pages, articles, and conversations as you browse"
            status="available"
            href="https://chromewebstore.google.com"
          />
        </div>
      </section>

      {/* Data Sources */}
      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Data Sources</h3>
          <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <SourceItem
            icon={<TerminalSquare size={18} />}
            name="VS Code Extension"
            description="Captures code sessions, file changes, and development context"
            status="available"
          />
          <SourceItem
            icon={<Plug size={18} />}
            name="MCP Protocol"
            description="Exposes memory via Model Context Protocol — used by connected agents"
            status={setupStatus?.configured_agents ? 'connected' : 'available'}
          />
        </div>
      </section>

      {/* Summary footer */}
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)',
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        boxShadow: 'var(--shadow-card)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '13px' }}>
          <CheckCircle2 size={16} color={setupStatus?.has_api_key ? 'var(--success)' : 'var(--text-tertiary)'} />
          Groq API Key
        </div>
        <div style={{ width: '1px', height: '16px', background: 'var(--border)' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '13px' }}>
          <CheckCircle2 size={16} color={setupStatus?.has_embedding ? 'var(--success)' : 'var(--text-tertiary)'} />
          Embeddings
        </div>
        <div style={{ width: '1px', height: '16px', background: 'var(--border)' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '13px' }}>
          <CheckCircle2 size={16} color={configuredAgents.length > 0 ? 'var(--success)' : 'var(--text-tertiary)'} />
          {configuredAgents.length} Agent{configuredAgents.length !== 1 ? 's' : ''} Connected
        </div>
      </div>
    </div>
  );
};
