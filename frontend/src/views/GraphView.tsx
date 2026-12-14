import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Network, RefreshCw, X, ExternalLink, Search, Clock, ZoomIn, ZoomOut, ChevronDown } from 'lucide-react';
import { API_BASE } from '../api';

const API = API_BASE;

const chipStyle: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: '6px',
  background: 'var(--surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--radius-sm)', padding: '6px 12px',
  color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 500,
  cursor: 'pointer', boxShadow: 'var(--shadow-card)', fontFamily: 'inherit'
};

const kbdStyle: React.CSSProperties = {
  fontSize: '9px', fontFamily: 'var(--font-mono)',
  background: 'var(--border-subtle)', padding: '1px 5px',
  borderRadius: '4px', color: 'var(--text-tertiary)'
};

const iconBtnStyle: React.CSSProperties = {
  width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'transparent', border: 'none', borderRadius: '6px',
  color: 'var(--text-secondary)', cursor: 'pointer'
};

interface GraphNode {
  id: number;
  name: string;
  type: string;
  episode_count: number;
  degree: number;
}

interface GraphEdge {
  src: string;
  dst: string;
  relation: string;
  valid_from: string;
  valid_to: string | null;
}

interface Fact {
  src: string;
  dst: string;
  relation: string;
  valid_from: string;
  valid_to: string | null;
  source_memory_id: string | null;
}

interface SimNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const TYPE_COLORS: Record<string, string> = {
  person: '#00D26A',
  organization: '#A855F7',
  tool: '#3B82F6',
  project: '#FACC15',
  place: '#EF4444',
  concept: '#EC4899',
};

const NODE_PALETTE = ['#3B82F6', '#EC4899', '#00D26A', '#FACC15', '#EF4444', '#A855F7', '#06B6D4', '#F97316'];

const hashName = (name: string) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = ((h << 5) - h + name.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const colorFor = (type: string, name?: string) => {
  // If there's a specific type color and the type isn't the catch-all 'concept', use it
  const typeColor = TYPE_COLORS[type?.toLowerCase()];
  if (typeColor && type?.toLowerCase() !== 'concept') return typeColor;
  // For 'concept' or unknown types, distribute colors by name hash
  if (name) return NODE_PALETTE[hashName(name) % NODE_PALETTE.length];
  return typeColor || '#9172f8';
};

export const GraphView: React.FC<{ onSelectMemory?: (id: string) => void }> = ({ onSelectMemory }) => {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [facts, setFacts] = useState<Fact[] | null>(null);
  const [query, setQuery] = useState('');
  const [hovered, setHovered] = useState<SimNode | null>(null);

  // Simulation state lives entirely in refs — React never re-renders
  // per physics frame; positions are written straight to the DOM.
  const simRef = useRef<Map<number, SimNode>>(new Map());
  const alphaRef = useRef(1);
  const rafRef = useRef(0);
  const runningRef = useRef(false);
  const nodeElsRef = useRef<Map<number, SVGGElement>>(new Map());
  const lineElsRef = useRef<Map<string, SVGLineElement>>(new Map());

  const dragRef = useRef<{ id: number; offsetX: number; offsetY: number } | null>(null);
  const panRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Viewport transform lives in a ref and is painted straight to the DOM,
  // so panning/zooming never re-renders the tree mid-gesture. React only
  // mirrors the zoom percentage for the readout label.
  const transformRef = useRef({ x: 0, y: 0, k: 1 });
  const labelRafRef = useRef(0);
  const discoveredNodesRef = useRef<Map<string, GraphNode>>(new Map());
  const discoveredEdgesRef = useRef<Map<string, Fact>>(new Map());
  // DB ids are positive autoincrement ints — click-discovered nodes use
  // negative temp ids so they can never collide with real entities.
  const nextTempIdRef = useRef(-1);
  const [zoomPct, setZoomPct] = useState(100);
  const [isPanning, setIsPanning] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);

  const applyTransform = useCallback(() => {
    const t = transformRef.current;
    gRef.current?.setAttribute('transform', `translate(${t.x},${t.y}) scale(${t.k})`);
  }, []);

  const commitTransform = useCallback(() => {
    applyTransform();
    if (!labelRafRef.current) {
      labelRafRef.current = requestAnimationFrame(() => {
        labelRafRef.current = 0;
        setZoomPct(Math.round(transformRef.current.k * 100));
      });
    }
  }, [applyTransform]);

  useEffect(() => {
    applyTransform();
    return () => cancelAnimationFrame(labelRafRef.current);
  }, [applyTransform]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setSelected(null);
    setFacts(null);
    try {
      const res = await fetch(`${API}/api/graph/overview?limit=80`);
      const data = await res.json();
      setNodes(data.nodes || []);
      setEdges(data.edges || []);

      const map = new Map<number, SimNode>();
      const list: GraphNode[] = data.nodes || [];
      nodeElsRef.current.clear();
      lineElsRef.current.clear();
      const present = new Set(list.map((n) => n.name.toLowerCase()));
      list.forEach((n, i) => {
        const angle = (2 * Math.PI * i) / Math.max(list.length, 1);
        const prev = simRef.current.get(n.id);
        map.set(n.id, prev && Number.isFinite(prev.x) && Number.isFinite(prev.y)
          ? { ...n, x: prev.x, y: prev.y, vx: 0, vy: 0 }
          : {
            ...n,
            x: 450 + 260 * Math.cos(angle),
            y: 320 + 220 * Math.sin(angle),
            vx: 0, vy: 0,
          });
      });
      // Re-apply click-discovered neighbours so Reload keeps expansions
      // (the overview now includes 1-hop neighbours itself, but the cap can
      // still cut overflow nodes that were previously expanded).
      for (const dn of discoveredNodesRef.current.values()) {
        if (present.has(dn.name.toLowerCase())) continue;
        present.add(dn.name.toLowerCase());
        const prev = simRef.current.get(dn.id);
        const angle = Math.random() * Math.PI * 2;
        map.set(dn.id, prev && Number.isFinite(prev.x) && Number.isFinite(prev.y)
          ? { ...dn, x: prev.x, y: prev.y, vx: 0, vy: 0 }
          : { ...dn, x: 450 + 260 * Math.cos(angle), y: 320 + 220 * Math.sin(angle), vx: 0, vy: 0 });
      }
      simRef.current = map;
      alphaRef.current = 1;
    } catch {
      setNodes([]);
      setEdges([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadOverview(); }, [loadOverview]);

  // ── Imperative position sync (no React re-render) ─────────────────
  const paintPositions = useCallback(() => {
    for (const n of simRef.current.values()) {
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
      const el = nodeElsRef.current.get(n.id);
      if (el) el.setAttribute('transform', `translate(${n.x},${n.y})`);
    }
    for (const [, line] of lineElsRef.current) {
      // endpoints stored as node ids on first mount; resolve live coords
      const sid = Number(line.getAttribute('data-src-id'));
      const did = Number(line.getAttribute('data-dst-id'));
      const a = simRef.current.get(sid);
      const b = simRef.current.get(did);
      if (!a || !b) continue;
      line.setAttribute('x1', String(a.x));
      line.setAttribute('y1', String(a.y));
      line.setAttribute('x2', String(b.x));
      line.setAttribute('y2', String(b.y));
    }
  }, []);

  const ensureRunning = useCallback(() => {
    if (runningRef.current) return;
    runningRef.current = true;
    const step = () => {
      const sim = simRef.current;
      const arr = [...sim.values()];
      const alpha = alphaRef.current;

      if (alpha >= 0.02 || dragRef.current) {
        // Repulsion — capped pair search: skip far-apart pairs entirely
        for (let i = 0; i < arr.length; i++) {
          const a = arr[i];
          for (let j = i + 1; j < arr.length; j++) {
            const b = arr[j];
            let dx = b.x - a.x, dy = b.y - a.y;
            let dist2 = dx * dx + dy * dy;
            if (dist2 > 110000) continue; // cutoff: weak influence, skip math
            if (dist2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; dist2 = 1; }
            const dist = Math.sqrt(dist2);
            const force = (6000 * alpha) / dist2;
            const fx = (dx / dist) * force, fy = (dy / dist) * force;
            a.vx -= fx; a.vy -= fy;
            b.vx += fx; b.vy += fy;
          }
        }

        // Springs along edges
        for (const [, line] of lineElsRef.current) {
          const s = simRef.current.get(Number(line.getAttribute('data-src-id')));
          const d = simRef.current.get(Number(line.getAttribute('data-dst-id')));
          if (!s || !d) continue;
          const dx = d.x - s.x, dy = d.y - s.y;
          const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
          const force = ((dist - 160) / dist) * 0.04 * alpha;
          const fx = dx * force, fy = dy * force;
          s.vx += fx; s.vy += fy;
          d.vx -= fx; d.vy -= fy;
        }

        // Gravity + integrate
        for (const n of arr) {
          n.vx += (450 - n.x) * 0.003 * alpha;
          n.vy += (320 - n.y) * 0.004 * alpha;
          if (dragRef.current?.id === n.id) { n.vx = 0; n.vy = 0; continue; }
          n.vx *= 0.82; n.vy *= 0.82;
          n.vy *= 0.82;
          n.x += Math.max(-30, Math.min(30, n.vx));
          n.y += Math.max(-30, Math.min(30, n.vy));
        }

        alphaRef.current = alpha * 0.975;
        paintPositions();
      } else {
        runningRef.current = false;
        return; // fully settled — cancel the loop entirely (zero CPU)
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, [paintPositions]);

  useEffect(() => {
    if (!loading && nodes.length > 0) ensureRunning();
    return () => { runningRef.current = false; cancelAnimationFrame(rafRef.current); };
  }, [loading, nodes, ensureRunning]);

  // ── Interaction ───────────────────────────────────────────────────
  const toWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const t = transformRef.current;
    return {
      x: (clientX - rect.left - t.x) / t.k,
      y: (clientY - rect.top - t.y) / t.k,
    };
  };

  const onNodePointerDown = (e: React.PointerEvent, node: SimNode) => {
    e.stopPropagation();
    const p = toWorld(e.clientX, e.clientY);
    dragRef.current = { id: node.id, offsetX: p.x - node.x, offsetY: p.y - node.y };
    alphaRef.current = Math.max(alphaRef.current, 0.4);
    ensureRunning(); // restart loop if it had settled
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const onBackgroundPointerDown = (e: React.PointerEvent) => {
    panRef.current = { sx: e.clientX, sy: e.clientY, ox: transformRef.current.x, oy: transformRef.current.y };
    setIsPanning(true);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (panRef.current) {
      const t = transformRef.current;
      transformRef.current = {
        ...t,
        x: panRef.current.ox + (e.clientX - panRef.current.sx),
        y: panRef.current.oy + (e.clientY - panRef.current.sy),
      };
      commitTransform();
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const n = simRef.current.get(drag.id);
    if (!n) return;
    const p = toWorld(e.clientX, e.clientY);
    n.x = p.x - drag.offsetX;
    n.y = p.y - drag.offsetY;
    paintPositions();
  };

  const onPointerUp = () => {
    dragRef.current = null;
    panRef.current = null;
    setIsPanning(false);
  };

  const zoomAt = useCallback((clientX: number, clientY: number, factor: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const t = transformRef.current;
    const k = Math.min(Math.max(t.k * factor, 0.25), 4);
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    transformRef.current = { k, x: mx - (mx - t.x) * (k / t.k), y: my - (my - t.y) * (k / t.k) };
    commitTransform();
  }, [commitTransform]);

  // Native non-passive wheel listener. Plain scroll must reach the page
  // (so scrolling down to the relations panel never touches the graph);
  // Ctrl/Cmd + wheel — or a trackpad pinch, which reports ctrlKey — zooms.
  useEffect(() => {
    if (loading || nodes.length === 0) return;
    const svg = svgRef.current;
    if (!svg) return;
    const onWheelNative = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0025));
    };
    svg.addEventListener('wheel', onWheelNative, { passive: false });
    return () => svg.removeEventListener('wheel', onWheelNative);
  }, [zoomAt, loading, nodes.length]);

  const resetView = () => {
    transformRef.current = { x: 0, y: 0, k: 1 };
    commitTransform();
  };

  // Fit entire graph in view (Supermemory-style "Fit")
  const fitView = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || simRef.current.size === 0) return;
    const arr = [...simRef.current.values()].filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
    if (arr.length === 0) return;
    const minX = Math.min(...arr.map((n) => n.x)) - 60;
    const maxX = Math.max(...arr.map((n) => n.x)) + 60;
    const minY = Math.min(...arr.map((n) => n.y)) - 60;
    const maxY = Math.max(...arr.map((n) => n.y)) + 60;
    const bw = Math.max(maxX - minX, 1);
    const bh = Math.max(maxY - minY, 1);
    const k = Math.min(Math.min(rect.width / bw, rect.height / bh), 1.6);
    transformRef.current = {
      k,
      x: (rect.width - bw * k) / 2 - minX * k,
      y: (rect.height - bh * k) / 2 - minY * k,
    };
    commitTransform();
  };

  // Re-center graph without changing zoom
  const centerView = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || simRef.current.size === 0) return;
    const arr = [...simRef.current.values()];
    const cx = arr.reduce((s, n) => s + n.x, 0) / arr.length;
    const cy = arr.reduce((s, n) => s + n.y, 0) / arr.length;
    const t = transformRef.current;
    transformRef.current = {
      ...t,
      x: rect.width / 2 - cx * t.k,
      y: rect.height / 2 - cy * t.k,
    };
    commitTransform();
  };

  const zoomAtCenter = (factor: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  };

  const selectEntity = async (node: GraphNode) => {
    setSelected(node);
    setFacts(null);
    try {
      const res = await fetch(`${API}/api/graph/facts/${encodeURIComponent(node.name.toLowerCase())}`);
      const data = await res.json();
      const factsData: Fact[] = data.facts || [];
      setFacts(factsData);

      // Add missing nodes from facts to the graph so edges render
      const existingNames = new Set(simNodes.map(n => n.name.toLowerCase()));
      const ensureDiscovered = (name: string) => {
        const key = name.toLowerCase();
        let nd = discoveredNodesRef.current.get(key);
        if (!nd) {
          nd = { id: nextTempIdRef.current--, name, type: 'concept', episode_count: 1, degree: 1 };
          discoveredNodesRef.current.set(key, nd);
        }
        return nd;
      };
      const newNodes: SimNode[] = [];
      factsData.forEach((f: Fact) => {
        // Persist discovered nodes
        const srcNd = ensureDiscovered(f.src);
        const dstNd = ensureDiscovered(f.dst);
        // Persist discovered edges
        const edgeKey = f.src.toLowerCase() + '|||' + f.dst.toLowerCase() + '|||' + f.relation;
        if (!discoveredEdgesRef.current.has(edgeKey)) {
          discoveredEdgesRef.current.set(edgeKey, f);
        }
        if (!existingNames.has(f.src.toLowerCase())) {
          existingNames.add(f.src.toLowerCase());
          const jx = 450 + 260 * Math.cos(Math.random() * Math.PI * 2);
          const jy = 320 + 220 * Math.sin(Math.random() * Math.PI * 2);
          newNodes.push({ ...srcNd, x: jx, y: jy, vx: 0, vy: 0 });
        }
        if (!existingNames.has(f.dst.toLowerCase())) {
          existingNames.add(f.dst.toLowerCase());
          const jx = 450 + 260 * Math.cos(Math.random() * Math.PI * 2);
          const jy = 320 + 220 * Math.sin(Math.random() * Math.PI * 2);
          newNodes.push({ ...dstNd, x: jx, y: jy, vx: 0, vy: 0 });
        }
      });
      if (newNodes.length > 0) {
        const map = new Map(simRef.current);
        newNodes.forEach(n => {
          map.set(n.id, { ...n, vx: 0, vy: 0 });
        });
        simRef.current = map;
        alphaRef.current = Math.max(alphaRef.current, 0.6);
        ensureRunning();
      }
    } catch {
      setFacts([]);
    }
  };

  useEffect(() => {
    if (selected && panelRef.current) {
      panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selected]);

  const q = query.trim().toLowerCase();
  const matches = (name: string) => !q || name.toLowerCase().includes(q);
  const simNodes = [...simRef.current.values()];
  const posByName = new Map(simNodes.flatMap((n) => [[n.name, n], [n.name.toLowerCase(), n]] as const));

  // Resolve link endpoints once per render pass (React mounts the lines)
  const resolvedEdges = edges
    .map((e) => {
      const s = posByName.get(e.src);
      const d = posByName.get(e.dst);
      return s && d ? { ...e, s, d } : null;
    })
    .filter(Boolean) as (GraphEdge & { s: SimNode; d: SimNode })[];

  // Add fact-based edges from discovered edges (persisted across clicks),
  // skipping ones the overview already draws (no double lines).
  const overviewEdgeKeys = new Set(
    resolvedEdges.map((e) => `${e.src.toLowerCase()}|||${e.dst.toLowerCase()}|||${e.relation}`)
  );
  const factEdges = [...discoveredEdgesRef.current.values()].map(f => {
    if (overviewEdgeKeys.has(`${f.src.toLowerCase()}|||${f.dst.toLowerCase()}|||${f.relation}`)) return null;
    const s = posByName.get(f.src) ?? posByName.get(f.src.toLowerCase());
    const d = posByName.get(f.dst) ?? posByName.get(f.dst.toLowerCase());
    if (!s || !d) return null;
    return { ...f, s, d } as GraphEdge & { s: SimNode; d: SimNode };
  }).filter((e): e is GraphEdge & { s: SimNode; d: SimNode } => e !== null);

  const allResolvedEdges = [...resolvedEdges, ...factEdges];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px 14px', gap: '12px', flexWrap: 'wrap', flexShrink: 0 }}>
        <div>
          <h2 style={{ fontSize: '25px', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Network size={20} color="var(--accent-strong)" /> Memory Graph
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Drag nodes · drag empty space to pan · Ctrl + scroll (or pinch) to zoom · click a node for details
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '6px',
            background: 'var(--bg-input)', border: '1px solid var(--border-hover)',
            borderRadius: '8px', padding: '6px 10px'
          }}>
            <Search size={13} color="var(--text-secondary)" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find entity..."
              style={{ background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-primary)', fontSize: '12px', width: '130px' }}
            />
          </div>
          <button onClick={loadOverview} title="Reload graph" style={{
            display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer',
            background: 'var(--bg-input)', border: '1px solid var(--border-hover)',
            borderRadius: '8px', padding: '7px 12px', color: 'var(--text-secondary)', fontSize: '12px'
          }}>
            <RefreshCw size={13} /> Reload
          </button>
        </div>
      </div>

      {/* Graph canvas */}
      <div className="glass-panel" style={{
        position: 'relative', flex: 1, minHeight: 480, margin: '0 16px 16px', borderRadius: '14px',
        overflow: 'hidden', border: '1px solid var(--border-subtle)'
      }}>
        {loading && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', fontSize: '13px', zIndex: 5 }}>
            Loading memory graph...
          </div>
        )}
        {!loading && nodes.length === 0 && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '13px', zIndex: 5 }}>
            <Network size={28} color="var(--text-tertiary)" />
            No entities in the graph yet.<br />
            Run <code style={{ color: 'var(--accent)' }}>python -m scripts.backfill_graph</code> to index existing memories.
          </div>
        )}

        {!loading && nodes.length > 0 && (
          <svg
            ref={svgRef}
            width="100%" height="100%"
            onPointerDown={onBackgroundPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            style={{ cursor: isPanning ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none', display: 'block' }}
          >
            <g ref={gRef}>
              {/* edges */}
              {allResolvedEdges.map((e, i) => {
                const superseded = !!e.valid_to;
                const highlighted =
                  hovered && (hovered.name === e.src || hovered.name === e.dst) ||
                  selected && (selected.name === e.src || selected.name === e.dst);
                return (
                  <line
                    key={`${e.src}-${e.relation}-${e.dst}-${i}`}
                    ref={(el) => {
                      const key = `${e.s.id}-${e.d.id}-${i}`;
                      if (!el) {
                        lineElsRef.current.delete(key);
                        return;
                      }
                      // Guard: inline refs re-run on every render — only
                      // register and position a line the first time.
                      if (lineElsRef.current.get(key) === el) return;
                      el.setAttribute('data-src-id', String(e.s.id));
                      el.setAttribute('data-dst-id', String(e.d.id));
                      el.setAttribute('x1', String(e.s.x));
                      el.setAttribute('y1', String(e.s.y));
                      el.setAttribute('x2', String(e.d.x));
                      el.setAttribute('y2', String(e.d.y));
                      lineElsRef.current.set(key, el);
                    }}
                    stroke={highlighted ? 'var(--accent-strong)' : superseded ? 'color-mix(in srgb, var(--danger) 40%, transparent)' : 'rgba(148, 163, 184, 0.5)'}
                    strokeWidth={highlighted ? 2 : 1.5}
                    strokeDasharray={superseded ? '4 4' : undefined}
                  />
                );
              })}
              {/* relation labels shown on hover/search */}
              {hovered && allResolvedEdges.filter((e) =>
                hovered.name === e.src || hovered.name === e.dst ||
                (selected && (selected.name === e.src || selected.name === e.dst))
              ).map((e, i) => (
                <text
                  key={`lbl-${i}`}
                  x={(e.s.x + e.d.x) / 2} y={(e.s.y + e.d.y) / 2 - 5}
                  fill={e.valid_to ? 'color-mix(in srgb, var(--danger) 75%, transparent)' : 'var(--accent-strong)'}
                  fontSize="9" textAnchor="middle"
                  style={{ pointerEvents: 'none' }}
                >
                  {e.relation}
                </text>
              ))}

              {/* nodes */}
              {simNodes.map((n) => {
                const r = 8 + Math.min(n.degree * 1.5, 14);
                const dimmed = !matches(n.name);
                const isSelected = selected?.id === n.id;
                return (
                  <g
                    key={n.id}
                    ref={(el) => {
                      if (!el) return;
                      // Guard: inline refs re-run on every render (hover,
                      // pan commit) — never clobber the live sim position.
                      if (nodeElsRef.current.get(n.id) === el) return;
                      nodeElsRef.current.set(n.id, el);
                      el.setAttribute('transform', `translate(${n.x},${n.y})`);
                    }}
                    opacity={dimmed ? 0.15 : 1}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(ev) => onNodePointerDown(ev, n)}
                    onMouseEnter={() => setHovered(n)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => selectEntity(n)}
                  >
                    {isSelected && (
                      <circle r={r} fill="none" stroke={colorFor(n.type, n.name)} strokeWidth={2} opacity={0.6}>
                        <animate attributeName="r" values={`${r};${r + 12};${r}`} dur="1.6s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.6;0.05;0.6" dur="1.6s" repeatCount="indefinite" />
                      </circle>
                    )}
                    <circle r={r + 4} fill={colorFor(n.type, n.name)} opacity={isSelected ? 0.35 : 0.15} />
                    <circle r={r} fill={colorFor(n.type, n.name)} stroke={isSelected ? 'var(--accent)' : 'var(--bg)'} strokeWidth={isSelected ? 2.5 : 1.5} />
                    <text y={r + 12} fill={isSelected ? 'var(--text-primary)' : 'var(--text-secondary)'} fontSize={isSelected ? 11 : 10} fontWeight={isSelected ? 700 : 400} textAnchor="middle">
                      {n.name.length > 22 ? n.name.slice(0, 20) + '…' : n.name}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Floating control chips (bottom-left, Supermemory-style) */}
        {!loading && nodes.length > 0 && (
          <div style={{
            position: 'absolute', bottom: '14px', left: '14px', display: 'flex', flexDirection: 'column',
            gap: '6px', alignItems: 'flex-start', zIndex: 6
          }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={fitView} title="Fit graph to view" style={chipStyle}>
                Fit <kbd style={kbdStyle}>F</kbd>
              </button>
              <button onClick={centerView} title="Center graph" style={chipStyle}>
                Center <kbd style={kbdStyle}>C</kbd>
              </button>
            </div>
            <div style={{ ...chipStyle, display: 'flex', alignItems: 'center', gap: '2px', padding: '4px 6px', cursor: 'default' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', minWidth: '34px', textAlign: 'center' }}>
                {zoomPct}%
              </span>
              <span style={{ width: 1, height: 14, background: 'var(--border-subtle)', margin: '0 2px' }} />
              <button onClick={() => zoomAtCenter(0.8)} title="Zoom out" style={iconBtnStyle}><ZoomOut size={13} /></button>
              <button onClick={() => zoomAtCenter(1.25)} title="Zoom in" style={iconBtnStyle}><ZoomIn size={13} /></button>
            </div>
            <button
              onClick={() => setLegendOpen((o) => !o)}
              style={{ ...chipStyle, padding: '7px 14px' }}
            >
              <span style={{ transform: legendOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s ease', display: 'inline-flex' }}>
                <ChevronDown size={12} style={{ transform: 'rotate(-90deg)' }} />
              </span>
              Legend
            </button>
            {legendOpen && (
              <div style={{
                ...chipStyle, display: 'flex', flexWrap: 'wrap', gap: '10px',
                padding: '10px 14px', maxWidth: '340px', cursor: 'default'
              }}>
                {Object.entries(TYPE_COLORS).map(([type, color]) => (
                  <span key={type} style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)', fontSize: '11px' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
                    {type}
                  </span>
                ))}
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)', fontSize: '11px' }}>
                  <span style={{ borderTop: '2px dashed color-mix(in srgb, var(--danger) 55%, transparent)', width: 16, display: 'inline-block' }} />
                  superseded
                </span>
              </div>
            )}
          </div>
        )}

        {/* "details below" affordance */}
        {!loading && selected && (
          <button
            onClick={() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
            className="anim-fade-in"
            style={{
              position: 'absolute', bottom: '14px', left: '50%', transform: 'translateX(-50%)',
              display: 'flex', alignItems: 'center', gap: '8px',
              background: 'var(--bg-card)', border: '1px solid var(--accent-border)',
              borderRadius: '9999px', padding: '8px 16px',
              color: 'var(--text-primary)', fontSize: '12px', fontWeight: 600,
              cursor: 'pointer', boxShadow: 'var(--shadow-card)',
              zIndex: 6, whiteSpace: 'nowrap'
            }}
          >
            <span style={{
              width: 8, height: 8, borderRadius: '50%', background: 'var(--success)',
              display: 'inline-block'
            }} />
            Viewing “{selected.name}” — details below
            <ChevronDown size={14} color="var(--accent-strong)" />
          </button>
        )}
      </div>

      {/* Entity detail panel */}
      {selected && (
        <div ref={panelRef} className="glass-panel anim-fade-in" style={{
          margin: '0 16px 16px', padding: '20px', borderRadius: '14px',
          border: '1px solid var(--border-subtle)',
          outline: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
          outlineOffset: '-1px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: colorFor(selected.type, selected.name), display: 'inline-block' }} />
              {selected.name}
              <span style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-secondary)' }}>
                · {selected.type} · {selected.episode_count} memories
              </span>
            </h3>
            <button onClick={() => { setSelected(null); setFacts(null); }}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <X size={16} />
            </button>
          </div>

          {facts === null && <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Loading facts...</p>}
          {facts?.length === 0 && (
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              No temporal facts recorded for this entity.
            </p>
          )}
          {facts && facts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {facts.map((f, i) => {
                const superseded = !!f.valid_to;
                return (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
                    background: superseded ? 'color-mix(in srgb, var(--danger) 6%, transparent)' : 'var(--bg-card)',
                    border: `1px solid ${superseded ? 'color-mix(in srgb, var(--danger) 18%, transparent)' : 'var(--bg-input)'}`,
                    padding: '10px 12px', borderRadius: '8px'
                  }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                      <strong>{f.src}</strong>
                      {' '}–[
                      <span style={{ color: 'var(--accent-strong)' }}>{f.relation}</span>]→{' '}
                      <strong>{f.dst}</strong>
                    </span>
                    {superseded && (
                      <span style={{ fontSize: '10px', color: 'var(--danger)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Clock size={10} /> ended {new Date(f.valid_to!).toLocaleDateString()}
                      </span>
                    )}
                    <span style={{ fontSize: '10px', color: 'var(--text-tertiary)', marginLeft: 'auto' }}>
                      since {new Date(f.valid_from).toLocaleDateString()}
                    </span>
                    {f.source_memory_id && onSelectMemory && (
                      <button
                        onClick={() => onSelectMemory(f.source_memory_id!)}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer',
                          background: 'var(--accent-soft)', color: 'var(--accent-strong)',
                          border: '1px solid var(--accent-border)',
                          borderRadius: '6px', padding: '3px 8px', fontSize: '10px'
                        }}
                      >
                        <ExternalLink size={10} /> source memory
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
