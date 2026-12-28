import React, { useEffect, useMemo, useState } from 'react';
import {
  Network,
  Users,
  FolderKanban,
  Wrench,
  Sparkles,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Send,
} from 'lucide-react';
import { TechnologyIcon } from './TechnologyIcon';
import { sanitizeNavigationUrl } from '../utils/securityHardening';
import { useSite } from '../context/SiteContext';
import {
  TECH_CONSTELLATION_DOMAINS,
  DEFAULT_CONSTELLATION_NODES,
  resolveConstellationNodes,
  getAdjacentNodeId,
  type TechDomain,
  type ResolvedTechNode,
} from '../utils/techGraph';

export type ConstellationDomain = TechDomain;
export type ConstellationNode = ResolvedTechNode;
export const CONSTELLATION_DOMAINS = TECH_CONSTELLATION_DOMAINS;
export const SKILL_CONSTELLATION_NODES = DEFAULT_CONSTELLATION_NODES;

interface SkillConstellationProps {
  onNavigate?: (path: string) => void;
}

export const SkillConstellation: React.FC<SkillConstellationProps> = ({ onNavigate }) => {
  const { settings, projects } = useSite();
  const [selectedDomain, setSelectedDomain] = useState<ConstellationDomain | 'ALL'>('ALL');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      const htmlReduced =
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('nitrox-reduced-motion');
      const themeReduced =
        Boolean(settings?.theme_settings?.respect_reduced_motion) &&
        settings?.theme_settings?.enable_animations === false;
      setPrefersReducedMotion(mq.matches || themeReduced || htmlReduced);
    };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [settings?.theme_settings?.respect_reduced_motion, settings?.theme_settings?.enable_animations]);

  const publishedProjects = useMemo(
    () => (projects || []).filter((p) => p.is_published !== false),
    [projects]
  );

  const nodes = useMemo(
    () => resolveConstellationNodes(settings?.constellation_nodes, publishedProjects),
    [settings?.constellation_nodes, publishedProjects]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    nodes[0]?.id || DEFAULT_CONSTELLATION_NODES[0].id
  );

  useEffect(() => {
    if (nodes.length > 0 && !nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(nodes[0].id);
    }
  }, [nodes, selectedNodeId]);

  const visibleNodes = useMemo(() => {
    if (selectedDomain === 'ALL') return nodes;
    return nodes.filter((n) => n.domain === selectedDomain);
  }, [nodes, selectedDomain]);

  const activeNode = useMemo(() => {
    const targetId = hoveredNodeId || selectedNodeId;
    return (
      nodes.find((n) => n.id === targetId) ||
      visibleNodes[0] ||
      nodes[0] ||
      DEFAULT_CONSTELLATION_NODES[0]
    );
  }, [hoveredNodeId, selectedNodeId, visibleNodes, nodes]);

  const edges = useMemo(() => {
    const map = new Map<string, { from: ResolvedTechNode; to: ResolvedTechNode }>();
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    nodes.forEach((node) => {
      node.connections.forEach((targetId) => {
        const target = nodeById.get(targetId);
        if (!target) return;
        const key = [node.id, target.id].sort().join('--');
        if (!map.has(key)) {
          map.set(key, { from: node, to: target });
        }
      });
    });

    return Array.from(map.values());
  }, [nodes]);

  const handleStepNode = (direction: 1 | -1) => {
    const pool = visibleNodes.length > 0 ? visibleNodes : nodes;
    const nextId = getAdjacentNodeId(pool, activeNode.id, direction);
    if (nextId) {
      setSelectedNodeId(nextId);
      setHoveredNodeId(null);
    }
  };

  const handleNodeKeyDown = (e: React.KeyboardEvent, nodeId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedNodeId(nodeId);
      setHoveredNodeId(null);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      handleStepNode(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      handleStepNode(-1);
    }
  };

  const handleNavigateTarget = (path: string) => {
    const safePath = sanitizeNavigationUrl(path, { allowExternal: false });
    if (!safePath) return;
    if (onNavigate) {
      onNavigate(safePath);
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.assign(safePath);
    }
  };

  return (
    <div className="w-full space-y-6" data-testid="skill-constellation">
      {/* Header & 7 Domain Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-[#050814] border border-white/12 backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#164BFF] border border-[#B7FF00]/50 flex items-center justify-center text-[#B7FF00] shrink-0">
            <Network className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-mono uppercase tracking-widest text-[#B7FF00]">
              Interactive Skill Constellation
            </div>
            <div className="text-xs text-white/70">
              Click, tap, or use keyboard arrows to inspect how NITROX Technology capabilities connect
            </div>
          </div>
        </div>

        {/* 7 Domain Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 no-scrollbar" role="group" aria-label="Filter constellation by domain">
          <button
            type="button"
            onClick={() => setSelectedDomain('ALL')}
            aria-pressed={selectedDomain === 'ALL'}
            className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-mono uppercase tracking-wider shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
              prefersReducedMotion ? '' : 'transition-all duration-200'
            } ${
              selectedDomain === 'ALL'
                ? 'bg-[#B7FF00] text-[#050814] font-bold shadow-[0_0_16px_rgba(183,255,0,0.35)]'
                : 'bg-white/[0.06] text-white/80 hover:text-white border border-white/10'
            }`}
          >
            All 7 Domains
          </button>

          {TECH_CONSTELLATION_DOMAINS.map(({ domain, color }) => {
            const isSelected = selectedDomain === domain;
            return (
              <button
                key={domain}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setSelectedDomain(domain);
                  setHoveredNodeId(null);
                  const firstInDomain = nodes.find((n) => n.domain === domain);
                  if (firstInDomain) setSelectedNodeId(firstInDomain.id);
                }}
                className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-mono uppercase tracking-wider shrink-0 flex items-center gap-1.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
                  prefersReducedMotion ? '' : 'transition-all duration-200'
                } ${
                  isSelected
                    ? 'bg-white/[0.12] text-white font-semibold'
                    : 'bg-white/[0.04] text-white/75 hover:text-white border-white/10'
                }`}
                style={{
                  borderColor: isSelected ? color : undefined,
                  boxShadow: isSelected ? `0 0 14px ${color}35` : undefined,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                {domain}
              </button>
            );
          })}
        </div>
      </div>

      {/* Constellation Canvas + Node Detail Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Constellation Graph */}
        <div
          className="xl:col-span-8 relative rounded-3xl bg-[#050814] border border-[#164BFF]/40 overflow-hidden p-4 md:p-6 flex flex-col justify-between min-h-[340px] md:min-h-[500px]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 45%, rgba(22, 75, 255,0.28) 0%, rgba(10,14,26,0.88) 55%, rgba(5,5,5,1) 100%)',
          }}
        >
          <div className="relative w-full h-full flex-1 flex items-center justify-center">
            <svg
              viewBox="0 0 1000 520"
              role="img"
              aria-label="NITROX Technology interactive skill constellation graph"
              className="w-full h-full max-h-[460px] select-none overflow-visible"
            >
              {/* Constellation Connection Lines */}
              {edges.map(({ from, to }) => {
                const isConnectedToActive =
                  activeNode.id === from.id || activeNode.id === to.id;
                const isDomainVisible =
                  selectedDomain === 'ALL' ||
                  from.domain === selectedDomain ||
                  to.domain === selectedDomain;

                return (
                  <line
                    key={`${from.id}-${to.id}`}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={
                      isConnectedToActive
                        ? activeNode.accentColor
                        : 'rgba(148, 163, 184, 0.22)'
                    }
                    strokeWidth={isConnectedToActive ? 2.4 : 1.2}
                    strokeDasharray={isConnectedToActive ? undefined : '5 5'}
                    opacity={isDomainVisible ? (isConnectedToActive ? 0.95 : 0.45) : 0.12}
                    className={prefersReducedMotion ? '' : 'transition-all duration-300'}
                  />
                );
              })}

              {/* Constellation Nodes */}
              {nodes.map((node) => {
                const isSelected = activeNode.id === node.id;
                const isConnected = activeNode.connections.includes(node.id);
                const isFocused = focusedNodeId === node.id;
                const isDimmed =
                  selectedDomain !== 'ALL' && node.domain !== selectedDomain;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    role="button"
                    tabIndex={isDimmed ? -1 : 0}
                    aria-pressed={isSelected}
                    aria-label={`${node.name} — ${node.domain}, lead ${node.responsibleMember}`}
                    data-testid={`constellation-node-${node.id}`}
                    onClick={() => {
                      setSelectedNodeId(node.id);
                      setHoveredNodeId(null);
                    }}
                    onKeyDown={(e) => handleNodeKeyDown(e, node.id)}
                    onFocus={() => {
                      setFocusedNodeId(node.id);
                      setSelectedNodeId(node.id);
                    }}
                    onBlur={() => setFocusedNodeId(null)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer focus:outline-none"
                    style={{
                      opacity: isDimmed ? 0.28 : 1,
                      transition: prefersReducedMotion ? 'none' : 'opacity 220ms ease',
                    }}
                  >
                    {/* Accessible focus ring */}
                    {isFocused && (
                      <circle
                        r={37}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                        strokeDasharray="4 3"
                      />
                    )}

                    {/* Outer pulse halo for active or connected node */}
                    {(isSelected || isConnected) && (
                      <circle
                        r={isSelected ? 32 : 24}
                        fill="none"
                        stroke={node.accentColor}
                        strokeWidth={isSelected ? 1.8 : 1}
                        opacity={isSelected ? 0.72 : 0.38}
                      />
                    )}

                    {/* Invisible 44px-equivalent hit target inside SVG */}
                    <circle r={34} fill="transparent" />

                    {/* Node core circle */}
                    <circle
                      r={isSelected ? 20 : 15}
                      fill={isSelected ? '#164BFF' : '#0D121A'}
                      stroke={node.accentColor}
                      strokeWidth={isSelected ? 3 : 2}
                    />

                    {/* Inner glowing dot */}
                    <circle
                      r={isSelected ? 7 : 5}
                      fill={node.accentColor}
                    />

                    {/* Domain Tag above node */}
                    <text
                      y={-26}
                      textAnchor="middle"
                      fill={node.accentColor}
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      {node.domain.toUpperCase()}
                    </text>

                    {/* Node Title Pill below node */}
                    <rect
                      x={-95}
                      y={24}
                      width={190}
                      height={24}
                      rx={8}
                      fill={isSelected ? '#131B26' : 'rgba(7, 9, 13, 0.90)'}
                      stroke={isSelected ? node.accentColor : 'rgba(255,255,255,0.16)'}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text
                      y={40}
                      textAnchor="middle"
                      fill={isSelected ? '#FFFFFF' : '#CBD5E1'}
                      fontSize="11"
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {node.name.length > 26 ? `${node.name.slice(0, 24)}…` : node.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Dedicated Touch-Friendly Mobile & Tablet Node Selector Grid */}
          <div className="lg:hidden mt-4 pt-4 border-t border-white/10 space-y-2.5" data-testid="constellation-mobile-nodes">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-white/70">
              <span>Tap Any Technology Node ({visibleNodes.length})</span>
              <span className="text-[#B7FF00]">Touch Friendly</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visibleNodes.map((node) => {
                const isSelected = activeNode.id === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedNodeId(node.id);
                      setHoveredNodeId(null);
                    }}
                    className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
                      prefersReducedMotion ? '' : 'transition-colors duration-150'
                    } ${
                      isSelected
                        ? 'bg-[#164BFF] border-[#B7FF00] text-white shadow-[0_0_16px_rgba(22,75,255,0.4)]'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/12 text-white/85'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: node.accentColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{node.name}</div>
                        <div className="text-[10px] font-mono text-white/70 truncate">
                          {node.domain} · Lead: {node.responsibleMember}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#B7FF00]' : 'text-white/40'}`} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Domain Legend & Keyboard Stepping Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-white/10 text-[11px] font-mono text-white/70">
            <span>
              {nodes.length} Capability Nodes · {edges.length} Cross-Department Links
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStepNode(-1)}
                aria-label="Previous technology node"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={() => handleStepNode(1)}
                aria-label="Next technology node"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Selected Constellation Node Inspector */}
        <div
          className="xl:col-span-4 rounded-3xl bg-[#050814] border border-[#164BFF]/40 p-6 flex flex-col justify-between backdrop-blur-xl shadow-xl"
          data-testid="skill-constellation-inspector"
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold border"
                style={{
                  backgroundColor: `${activeNode.accentColor}18`,
                  borderColor: `${activeNode.accentColor}50`,
                  color: activeNode.accentColor,
                }}
              >
                <Sparkles className="w-3 h-3" />
                {activeNode.domain}
              </span>
              <span className="text-[11px] font-mono text-white/60">
                {activeNode.connections.length} Connected Nodes
              </span>
            </div>

            <div>
              <h3 className="text-xl font-display font-bold text-white tracking-tight">
                {activeNode.name}
              </h3>
              <p className="text-sm text-white/80 leading-relaxed mt-2">
                {activeNode.shortDescription}
              </p>
            </div>

            {/* Responsible Team Member */}
            <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#164BFF]/25 border border-[#164BFF]/60 flex items-center justify-center text-[#B7FF00] shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-white/60">
                    Responsible Team Lead
                  </div>
                  <div className="text-sm font-semibold text-white truncate">
                    {activeNode.responsibleMember}
                  </div>
                  <div className="text-[11px] text-[#B7FF00] truncate">
                    {activeNode.responsibleDepartment}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleNavigateTarget('/team')}
                aria-label={`View ${activeNode.responsibleMember} in NITROX Technology team`}
                className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-white/80 hover:text-white border border-white/12 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            {/* Related Software */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-white/70">
                <Wrench className="w-3.5 h-3.5 text-[#B7FF00]" />
                <span>Related Software &amp; Tools</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeNode.relatedSoftware.map((software) => (
                  <span
                    key={software}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/12 text-xs text-white"
                  >
                    <TechnologyIcon name={software} size={14} />
                    <span>{software}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Related Projects */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-white/70">
                <FolderKanban className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Related NITROX Projects</span>
              </div>
              <div className="space-y-1.5">
                {activeNode.relatedProjects.map((proj) => (
                  <button
                    key={proj.slug}
                    type="button"
                    onClick={() => handleNavigateTarget(`/projects/${proj.slug}`)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/[0.04] hover:bg-[#164BFF]/25 border border-white/10 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                  >
                    <span className="text-xs font-medium text-white">
                      {proj.title}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-white/60 group-hover:text-[#B7FF00]" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-5 mt-5 border-t border-white/10">
            <button
              type="button"
              onClick={() => handleNavigateTarget('/order')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#B7FF00] hover:bg-white text-[#050814] font-extrabold text-xs font-mono uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Order Service With This Stack</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
