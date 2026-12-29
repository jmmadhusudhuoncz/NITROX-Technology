import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Sparkles,
  Layers,
  Orbit,
  Eye,
  EyeOff,
  CheckCircle2,
  Hand,
  RotateCcw,
  Users,
  FolderKanban,
} from 'lucide-react';
import type { Skill, SkillCategory, OrbitStackSettings } from '../types/database';
import { TechnologyIcon, resolveTechnologyIconMeta } from './TechnologyIcon';
import { NitroxLogo } from './NitroxLogo';
import { BASELINE_ORBIT_SETTINGS } from '../data/baselineShowcase';
import { useSite } from '../context/SiteContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';

interface EllipticalTechOrbitProps {
  skills?: Skill[];
  categories?: SkillCategory[];
  settings?: OrbitStackSettings;
  compact?: boolean;
  coreImageUrl?: string;
  onNavigate?: (path: string) => void;
}

interface RingDefinition {
  ring: number;
  label: string;
  rx: number;
  ry: number;
  tiltDeg: number;
  speedFactor: number;
  direction: 1 | -1;
  strokeColor: string;
}

const RING_DEFINITIONS: RingDefinition[] = [
  {
    ring: 1,
    label: 'Ring 01 · Programming & Core Languages',
    rx: 158,
    ry: 64,
    tiltDeg: -7,
    speedFactor: 1.12,
    direction: 1,
    strokeColor: 'rgba(183, 255, 0, 0.45)',
  },
  {
    ring: 2,
    label: 'Ring 02 · Frontend, Backend & Runtime',
    rx: 215,
    ry: 88,
    tiltDeg: 6,
    speedFactor: 0.9,
    direction: -1,
    strokeColor: 'rgba(22, 75, 255, 0.55)',
  },
  {
    ring: 3,
    label: 'Ring 03 · Cloud DB, Branding & Design',
    rx: 272,
    ry: 112,
    tiltDeg: -5,
    speedFactor: 0.74,
    direction: 1,
    strokeColor: 'rgba(56, 189, 248, 0.36)',
  },
  {
    ring: 4,
    label: 'Ring 04 · UI/UX, 3D & Game Engines',
    rx: 328,
    ry: 135,
    tiltDeg: 5,
    speedFactor: 0.62,
    direction: -1,
    strokeColor: 'rgba(242, 78, 30, 0.30)',
  },
  {
    ring: 5,
    label: 'Ring 05 · Video, AI/ML & Robotics',
    rx: 382,
    ry: 156,
    tiltDeg: -4,
    speedFactor: 0.52,
    direction: 1,
    strokeColor: 'rgba(168, 85, 247, 0.28)',
  },
  {
    ring: 6,
    label: 'Ring 06 · SEO, PM, DevOps & Collaboration',
    rx: 436,
    ry: 178,
    tiltDeg: 3,
    speedFactor: 0.44,
    direction: -1,
    strokeColor: 'rgba(22, 75, 255, 0.40)',
  },
];

const AMBIENT_PARTICLE_KEYS = [
  'React',
  'TypeScript',
  'Blender',
  'Figma',
  'Supabase',
  'Python',
  'Unreal Engine',
  'Docker',
];

const STATUS_BADGE_STYLES: Record<
  string,
  { bg: string; border: string; text: string; dot: string }
> = {
  'Actively Used': {
    bg: 'rgba(183, 255, 0, 0.16)',
    border: 'rgba(183, 255, 0, 0.48)',
    text: '#B7FF00',
    dot: '#B7FF00',
  },
  Familiar: {
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)',
    text: '#7DD3FC',
    dot: '#38BDF8',
  },
  Planned: {
    bg: 'rgba(168, 85, 247, 0.14)',
    border: 'rgba(168, 85, 247, 0.38)',
    text: '#D8B4FE',
    dot: '#A855F7',
  },
  Experienced: {
    bg: 'rgba(183, 255, 0, 0.16)',
    border: 'rgba(183, 255, 0, 0.48)',
    text: '#A3E635',
    dot: '#B7FF00',
  },
  'Building Projects': {
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.4)',
    text: '#6EE7B7',
    dot: '#10B981',
  },
  Practicing: {
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)',
    text: '#7DD3FC',
    dot: '#38BDF8',
  },
  Learning: {
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.38)',
    text: '#FCD34D',
    dot: '#F59E0B',
  },
  Exploring: {
    bg: 'rgba(168, 85, 247, 0.14)',
    border: 'rgba(168, 85, 247, 0.38)',
    text: '#D8B4FE',
    dot: '#A855F7',
  },
};

interface OrbitNodeDescriptor {
  skill: Skill;
  ringDef: RingDefinition;
  baseAngleDeg: number;
  angularVelocityDeg: number;
  cosTilt: number;
  sinTilt: number;
}

function computeOrbitNodeGeometry(
  desc: OrbitNodeDescriptor,
  elapsedSec: number,
  dragRotationDeg: number
) {
  const currentAngleRad =
    ((desc.baseAngleDeg +
      elapsedSec * desc.angularVelocityDeg +
      dragRotationDeg * desc.ringDef.direction) *
      Math.PI) /
    180;

  const rawX = Math.cos(currentAngleRad) * desc.ringDef.rx;
  const rawY = Math.sin(currentAngleRad) * desc.ringDef.ry;
  const x = rawX * desc.cosTilt - rawY * desc.sinTilt;
  const y = rawX * desc.sinTilt + rawY * desc.cosTilt;

  const depth = Math.sin(currentAngleRad);
  const scale = 0.78 + (depth + 1) * 0.17;
  const opacity = 0.48 + (depth + 1) * 0.26;
  const zIndex = depth >= 0 ? 30 + Math.round(depth * 20) : 10 + Math.round((depth + 1) * 10);

  return { x, y, scale, opacity, zIndex };
}

export const EllipticalTechOrbit: React.FC<EllipticalTechOrbitProps> = ({
  skills: skillsProp,
  categories: categoriesProp,
  settings: settingsProp,
  compact = false,
  onNavigate,
}) => {
  const cms = useSite();
  const skills = skillsProp ?? cms.skills ?? [];
  const categories = categoriesProp ?? cms.skillCategories ?? [];
  const settings = settingsProp || cms.orbitSettings || BASELINE_ORBIT_SETTINGS;

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [hoveredSkillId, setHoveredSkillId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(!settings.auto_rotate);
  const [showLabels, setShowLabels] = useState<boolean>(settings.show_labels);
  const [showRings, setShowRings] = useState<boolean>(settings.show_orbits);
  const [isInViewport, setIsInViewport] = useState<boolean>(true);
  const [hasManualDragAngle, setHasManualDragAngle] = useState<boolean>(false);

  const systemReducedMotion = usePrefersReducedMotion();
  const isTabVisible = useDocumentVisibility();
  const themeReduced =
    Boolean(cms.settings?.theme_settings?.respect_reduced_motion) &&
    cms.settings?.theme_settings?.enable_animations === false;
  const reducedMotion = systemReducedMotion || themeReduced;

  // Imperative 60Hz refs (zero React state updates inside requestAnimationFrame)
  const elapsedSecRef = useRef<number>(0);
  const dragRotationDegRef = useRef<number>(0);
  const [isDraggingOrbit, setIsDraggingOrbit] = useState<boolean>(false);
  const dragStartXRef = useRef<number>(0);
  const dragStartAngleRef = useRef<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageRectRef = useRef<DOMRect | null>(null);
  const orbitCanvasRef = useRef<HTMLDivElement | null>(null);
  const parallaxRafRef = useRef<number | null>(null);
  const pendingParallaxRef = useRef<{ x: number; y: number } | null>(null);
  const nodeButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const ambientParticleRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setIsInViewport(entries[0].isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const clearRect = () => {
      stageRectRef.current = null;
    };
    window.addEventListener('resize', clearRect, { passive: true });
    return () => {
      window.removeEventListener('resize', clearRect);
      if (parallaxRafRef.current !== null) {
        cancelAnimationFrame(parallaxRafRef.current);
      }
    };
  }, []);

  // Live Supabase skills are used directly without static baseline substitution

  const publishedSkillsCount = useMemo(
    () => skills.filter((s) => s.is_published !== false).length,
    [skills]
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sk of skills) {
      if (sk.is_published !== false && sk.category_id) {
        counts.set(sk.category_id, (counts.get(sk.category_id) || 0) + 1);
      }
    }
    return counts;
  }, [skills]);

  const orbitSkills = useMemo(() => {
    const published = skills.filter((s) => s.is_published !== false);
    const featured = published.filter((s) => s.is_featured || s.orbit_ring !== null);
    const base = featured.length > 0 ? featured : published;
    if (selectedCategoryId === 'all') return base;
    return base.filter((s) => s.category_id === selectedCategoryId);
  }, [skills, selectedCategoryId]);

  const activeSkill = useMemo(() => {
    const targetId = hoveredSkillId || activeSkillId;
    if (targetId) {
      const found =
        orbitSkills.find((s) => s.id === targetId) ||
        skills.find((s) => s.id === targetId);
      if (found) return found;
    }
    return orbitSkills[0] || skills[0] || null;
  }, [hoveredSkillId, activeSkillId, orbitSkills, skills]);

  const nodeDescriptors = useMemo<OrbitNodeDescriptor[]>(() => {
    const byRing = new Map<number, Skill[]>();
    RING_DEFINITIONS.forEach((r) => byRing.set(r.ring, []));

    orbitSkills.forEach((sk, idx) => {
      const r =
        sk.orbit_ring && sk.orbit_ring >= 1 && sk.orbit_ring <= 6
          ? sk.orbit_ring
          : (idx % 6) + 1;
      byRing.get(r)?.push(sk);
    });

    const list: OrbitNodeDescriptor[] = [];
    RING_DEFINITIONS.forEach((ringDef) => {
      const items = byRing.get(ringDef.ring) || [];
      const count = items.length;
      if (count === 0) return;

      const tiltRad = (ringDef.tiltDeg * Math.PI) / 180;
      const cosTilt = Math.cos(tiltRad);
      const sinTilt = Math.sin(tiltRad);

      items.forEach((skill, i) => {
        const baseAngleDeg = (360 / count) * i;
        const speedMult = skill.orbit_speed || 1;
        const angularVelocityDeg = 13 * ringDef.speedFactor * speedMult * ringDef.direction;
        list.push({
          skill,
          ringDef,
          baseAngleDeg,
          angularVelocityDeg,
          cosTilt,
          sinTilt,
        });
      });
    });

    return list;
  }, [orbitSkills]);

  const activeSkillIdResolved = activeSkill?.id || null;
  const activeIdRef = useRef<string | null>(activeSkillIdResolved);
  const hoveredIdRef = useRef<string | null>(hoveredSkillId);
  activeIdRef.current = activeSkillIdResolved;
  hoveredIdRef.current = hoveredSkillId;

  const applyOrbitFrameToDom = useCallback(() => {
    const elapsed = elapsedSecRef.current;
    const dragDeg = dragRotationDegRef.current;
    const activeId = activeIdRef.current;
    const hoveredId = hoveredIdRef.current;

    for (const desc of nodeDescriptors) {
      const btn = nodeButtonRefs.current[desc.skill.id];
      if (!btn) continue;
      const geom = computeOrbitNodeGeometry(desc, elapsed, dragDeg);
      const isFocused = desc.skill.id === hoveredId || desc.skill.id === activeId;
      const effectiveScale = isFocused ? Math.max(geom.scale * 1.18, 1.15) : geom.scale;
      btn.style.transform = `translate3d(${geom.x.toFixed(1)}px, ${geom.y.toFixed(1)}px, 0) scale(${effectiveScale.toFixed(3)})`;
      btn.style.opacity = isFocused ? '1' : geom.opacity.toFixed(3);
      btn.style.zIndex = String(isFocused ? 60 : geom.zIndex);
    }

    if (!reducedMotion) {
      for (let idx = 0; idx < AMBIENT_PARTICLE_KEYS.length; idx++) {
        const el = ambientParticleRefs.current[idx];
        if (!el) continue;
        const floatY = Math.sin(elapsed * 0.9 + idx) * 8;
        el.style.transform = `translate3d(0, ${floatY.toFixed(1)}px, 0)`;
      }
    }
  }, [nodeDescriptors, reducedMotion]);

  // Apply initial/updated focus geometry cleanly without waiting for next rAF tick
  useEffect(() => {
    applyOrbitFrameToDom();
  }, [applyOrbitFrameToDom, activeSkillIdResolved, hoveredSkillId]);

  const shouldAnimate =
    !isPaused &&
    !isDraggingOrbit &&
    !reducedMotion &&
    isInViewport &&
    isTabVisible &&
    !(settings.pause_on_hover && Boolean(hoveredSkillId));

  useEffect(() => {
    if (!shouldAnimate) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;
      elapsedSecRef.current += dt * (settings.orbit_speed_multiplier || 1);
      applyOrbitFrameToDom();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [shouldAnimate, settings.orbit_speed_multiplier, applyOrbitFrameToDom]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsDraggingOrbit(true);
    dragStartXRef.current = e.clientX;
    dragStartAngleRef.current = dragRotationDegRef.current;
    stageRectRef.current = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingOrbit) {
      const deltaX = e.clientX - dragStartXRef.current;
      const nextAngle = dragStartAngleRef.current + deltaX * 0.42;
      dragRotationDegRef.current = nextAngle;
      if ((nextAngle !== 0) !== hasManualDragAngle) {
        setHasManualDragAngle(nextAngle !== 0);
      }
      applyOrbitFrameToDom();
    }

    if (!settings.enable_parallax || reducedMotion || !orbitCanvasRef.current) return;
    if (!stageRectRef.current && stageRef.current) {
      stageRectRef.current = stageRef.current.getBoundingClientRect();
    }
    const rect = stageRectRef.current;
    if (!rect || !rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    pendingParallaxRef.current = { x: nx * 10, y: ny * 6 };

    if (parallaxRafRef.current === null) {
      parallaxRafRef.current = requestAnimationFrame(() => {
        parallaxRafRef.current = null;
        const pt = pendingParallaxRef.current;
        if (pt && orbitCanvasRef.current) {
          orbitCanvasRef.current.style.transform = `translate3d(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px, 0)`;
        }
      });
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingOrbit) {
      setIsDraggingOrbit(false);
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  };

  const handlePointerLeave = () => {
    setIsDraggingOrbit(false);
    stageRectRef.current = null;
    pendingParallaxRef.current = null;
    if (orbitCanvasRef.current) {
      orbitCanvasRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  const handleResetDragAngle = () => {
    dragRotationDegRef.current = 0;
    setHasManualDragAngle(false);
    applyOrbitFrameToDom();
  };

  const activeSkillMeta = activeSkill
    ? resolveTechnologyIconMeta(activeSkill.icon_key || activeSkill.name, activeSkill.icon)
    : null;

  const activeCategoryName = useMemo(() => {
    if (!activeSkill) return 'Technology';
    if (activeSkill.category_name) return activeSkill.category_name;
    const cat = categories.find((c) => c.id === activeSkill.category_id);
    return cat?.name || activeSkillMeta?.category || 'Technology';
  }, [activeSkill, categories, activeSkillMeta]);

  const activeStatus =
    activeSkill?.learning_status ||
    activeSkill?.level_label ||
    'Actively Used';

  const statusStyle =
    STATUS_BADGE_STYLES[activeStatus] || STATUS_BADGE_STYLES['Actively Used'];

  const activeAssignedMembers = useMemo(() => {
    if (!activeSkill) return [];
    return Array.isArray(activeSkill.assigned_members)
      ? activeSkill.assigned_members.filter(Boolean)
      : [];
  }, [activeSkill]);

  const activeRelatedProjects = useMemo(() => {
    if (!activeSkill) return [];
    return Array.isArray(activeSkill.related_projects)
      ? activeSkill.related_projects.filter(Boolean)
      : [];
  }, [activeSkill]);

  return (
    <div className="w-full space-y-6">
      {/* Control & Category Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-[#050814] border border-white/12 md:backdrop-blur-xl shadow-lg">
        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-mono uppercase tracking-wider transition-colors shrink-0 flex items-center gap-1.5 ${
              selectedCategoryId === 'all'
                ? 'bg-[#B7FF00] text-[#050814] font-bold shadow-[0_0_20px_rgba(183, 255, 0,0.4)]'
                : 'bg-white/[0.06] text-white/75 hover:text-white hover:bg-white/[0.12] border border-white/10'
            }`}
          >
            <Orbit className="w-3.5 h-3.5" />
            All Ecosystem ({publishedSkillsCount})
          </button>

          {categories
            .filter((c) => c.is_published !== false)
            .map((cat) => {
              const count = categoryCounts.get(cat.id) || 0;
              const isSelected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-mono uppercase tracking-wider transition-colors shrink-0 ${
                    isSelected
                      ? 'bg-[#164BFF] text-white border border-[#B7FF00]/60 font-semibold shadow-[0_0_15px_rgba(22, 75, 255,0.35)]'
                      : 'bg-white/[0.05] text-white/70 hover:text-white hover:bg-white/[0.1] border border-white/10'
                  }`}
                >
                  {cat.name} <span className="opacity-60">({count})</span>
                </button>
              );
            })}
        </div>

        {/* Orbit Playback Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {hasManualDragAngle && (
            <button
              type="button"
              onClick={handleResetDragAngle}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono uppercase tracking-wider bg-white/[0.05] text-white/75 hover:text-white border border-white/12 transition-colors"
              title="Reset manual drag rotation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Angle
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono uppercase tracking-wider bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/12 transition-colors"
            title={isPaused ? 'Resume orbital motion' : 'Pause orbital motion'}
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5 text-[#B7FF00]" />
                Resume
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-[#B7FF00]" />
                Pause
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono uppercase tracking-wider border transition-colors ${
              showLabels
                ? 'bg-[#164BFF] text-white border-[#B7FF00]/60'
                : 'bg-white/[0.04] text-white/70 border-white/12'
            }`}
          >
            {showLabels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Labels
          </button>

          <button
            type="button"
            onClick={() => setShowRings((v) => !v)}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono uppercase tracking-wider border transition-colors ${
              showRings
                ? 'bg-[#164BFF] text-white border-[#B7FF00]/60'
                : 'bg-white/[0.04] text-white/70 border-white/12'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Orbits
          </button>
        </div>
      </div>

      {/* Main Layout: 3D Elliptical Stage + Active Technology Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Desktop & Tablet Elliptical Stage */}
        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerLeave={handlePointerLeave}
          className={`xl:col-span-8 relative rounded-3xl bg-[#050814] border border-[#164BFF]/40 overflow-hidden flex items-center justify-center select-none ${
            isDraggingOrbit ? 'cursor-grabbing' : 'cursor-grab'
          } ${compact ? 'min-h-[440px] md:min-h-[500px]' : 'min-h-[480px] md:min-h-[560px]'}`}
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 50%, rgba(22, 75, 255,0.32) 0%, rgba(10,14,26,0.88) 52%, rgba(5,5,5,1) 100%)',
          }}
        >
          {/* Subtle grid backdrop */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)',
              backgroundSize: '44px 44px',
            }}
          />

          {/* Ambient Floating Technology Icon Particles */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-25">
            {AMBIENT_PARTICLE_KEYS.map((techName, idx) => {
              const leftPct = 8 + ((idx * 13) % 84);
              const topPct = 10 + ((idx * 19) % 78);
              return (
                <div
                  key={techName}
                  ref={(el) => {
                    ambientParticleRefs.current[idx] = el;
                  }}
                  className="absolute will-change-transform"
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: 'translate3d(0, 0px, 0)',
                  }}
                >
                  <TechnologyIcon name={techName} size={16} />
                </div>
              );
            })}
          </div>

          {/* Interactive Drag Hint Pill */}
          <div className="hidden md:flex items-center gap-1.5 absolute top-4 left-4 z-30 px-3 py-1.5 rounded-xl bg-[#050814]/85 border border-white/15 text-[11px] font-mono text-white/80 pointer-events-none">
            <Hand className="w-3.5 h-3.5 text-[#B7FF00]" />
            <span>Drag orbit to rotate · Click any logo to inspect</span>
          </div>

          {/* Desktop / Tablet Interactive Orbit Canvas */}
          <div
            ref={orbitCanvasRef}
            className="hidden md:flex relative w-full h-full items-center justify-center"
            style={{
              transform: 'translate3d(0px, 0px, 0)',
              transition: 'transform 180ms ease-out',
            }}
          >
            {/* SVG Elliptical Ring Paths */}
            {showRings && (
              <svg
                viewBox="-470 -220 940 440"
                className="w-full h-full max-w-[940px] max-h-[460px] pointer-events-none overflow-visible"
              >
                <defs>
                  <radialGradient id="coreGlowGrad" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="rgba(22, 75, 255, 0.48)" />
                    <stop offset="60%" stopColor="rgba(183, 255, 0, 0.12)" />
                    <stop offset="100%" stopColor="rgba(22, 75, 255, 0)" />
                  </radialGradient>
                </defs>

                <circle cx="0" cy="0" r="120" fill="url(#coreGlowGrad)" />

                {RING_DEFINITIONS.map((ring) => (
                  <g key={ring.ring} transform={`rotate(${ring.tiltDeg})`}>
                    <ellipse
                      cx="0"
                      cy="0"
                      rx={ring.rx}
                      ry={ring.ry}
                      fill="none"
                      stroke={ring.strokeColor}
                      strokeWidth="1.35"
                      strokeDasharray={ring.ring % 2 === 0 ? '6 6' : undefined}
                    />
                  </g>
                ))}
              </svg>
            )}

            {/* Central NITROX Technology Core */}
            <div
              className="absolute z-20 flex flex-col items-center justify-center w-28 h-28 rounded-full bg-[#164BFF] border-2 border-[#B7FF00] shadow-[0_0_45px_rgba(22, 75, 255,0.65)] backdrop-blur-xl pointer-events-none"
            >
              <NitroxLogo size={34} variant="mark" className="mb-1" />
              <span className="text-[11px] font-display font-bold tracking-widest text-white uppercase leading-none">
                {settings.core_title || 'NITROX'}
              </span>
              <span className="text-[8px] font-mono tracking-[0.2em] text-[#B7FF00] uppercase mt-1">
                {settings.core_subtitle || 'TECHNOLOGY'}
              </span>
            </div>

            {/* Orbiting Technology Nodes (Positions updated directly via nodeButtonRefs at 60Hz) */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {nodeDescriptors.map((desc) => {
                const { skill } = desc;
                const geom = computeOrbitNodeGeometry(
                  desc,
                  elapsedSecRef.current,
                  dragRotationDegRef.current
                );
                const meta = resolveTechnologyIconMeta(
                  skill.icon_key || skill.name,
                  skill.icon
                );
                const brandColor = skill.glow_color || meta.brandColor || '#B7FF00';
                const isSelected = activeSkill?.id === skill.id;
                const isHovered = hoveredSkillId === skill.id;

                return (
                  <button
                    key={skill.id}
                    ref={(el) => {
                      nodeButtonRefs.current[skill.id] = el;
                    }}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveSkillId(skill.id)}
                    onMouseEnter={() => setHoveredSkillId(skill.id)}
                    onMouseLeave={() => setHoveredSkillId(null)}
                    aria-label={`Inspect ${skill.name} (${activeCategoryName})`}
                    className="pointer-events-auto absolute group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] rounded-2xl will-change-transform"
                    style={{
                      transform: `translate3d(${geom.x.toFixed(1)}px, ${geom.y.toFixed(1)}px, 0) scale(${
                        (isHovered || isSelected ? Math.max(geom.scale * 1.18, 1.15) : geom.scale).toFixed(3)
                      })`,
                      opacity: isHovered || isSelected ? 1 : geom.opacity,
                      zIndex: isHovered || isSelected ? 60 : geom.zIndex,
                    }}
                  >
                    <div
                      className={`relative flex items-center justify-center w-11 h-11 rounded-2xl border transition-[background-color,border-color,box-shadow] duration-200 ${
                        isSelected || isHovered
                          ? 'bg-[#131B26] ring-2 ring-[#B7FF00]/60'
                          : 'bg-[#0D121A]/90 hover:bg-[#131B26]'
                      }`}
                      style={{
                        borderColor:
                          isSelected || isHovered ? brandColor : `${brandColor}55`,
                        boxShadow:
                          isSelected || isHovered
                            ? `0 0 24px ${brandColor}70, inset 0 0 12px ${brandColor}30`
                            : `0 4px 14px rgba(0,0,0,0.6), 0 0 12px ${brandColor}25`,
                      }}
                    >
                      <TechnologyIcon
                        name={skill.name}
                        icon={skill.icon}
                        iconProvider={skill.icon_provider}
                        iconKey={skill.icon_key}
                        customIconUrl={skill.custom_icon_url}
                        customSvg={skill.custom_svg}
                        brandColor={meta.brandColor}
                        size={skill.icon_size || 21}
                      />
                    </div>

                    {/* Floating Node Label */}
                    {(showLabels || isHovered || isSelected) && (
                      <span
                        className={`mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono tracking-wide whitespace-nowrap block mx-auto border transition-colors ${
                          isSelected || isHovered
                            ? 'bg-[#0D1117] text-white border-[#B7FF00]/60 font-semibold shadow-lg'
                            : 'bg-[#07090D]/85 text-[#CBD5E1] border-white/[0.08]'
                        }`}
                      >
                        {skill.name}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Responsive Compact Orbit + Touch Grid */}
          <div className="relative z-10 md:hidden w-full p-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 shrink-0 rounded-full bg-[#B7FF00]/15 border border-[#B7FF00]/50 flex items-center justify-center">
                  <NitroxLogo size={22} variant="mark" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-display font-bold text-white uppercase tracking-wider">
                    {settings.core_title || 'NITROX'} {settings.core_subtitle || 'TECHNOLOGY'}
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">
                    Tap any technology icon to inspect details
                  </div>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap text-[11px] font-mono text-[#B7FF00] px-2.5 py-1 rounded-lg bg-[#050814]/90 border border-[#B7FF00]/35">
                {orbitSkills.length} Tools
              </span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
              {orbitSkills.map((skill) => {
                const meta = resolveTechnologyIconMeta(
                  skill.icon_key || skill.name,
                  skill.icon
                );
                const isSelected = activeSkill?.id === skill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`Inspect ${skill.name}`}
                    onClick={() => setActiveSkillId(skill.id)}
                    className={`flex flex-col items-center justify-center p-2.5 min-h-[60px] rounded-2xl border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
                      reducedMotion ? '' : 'transition-colors'
                    } ${
                      isSelected
                        ? 'bg-[#131B26] border-[#B7FF00] shadow-[0_0_16px_rgba(183,255,0,0.3)]'
                        : 'bg-[#0D1117]/90 border-white/[0.07]'
                    }`}
                  >
                    <TechnologyIcon
                      name={skill.name}
                      icon={skill.icon}
                      iconProvider={skill.icon_provider}
                      iconKey={skill.icon_key}
                      customIconUrl={skill.custom_icon_url}
                      customSvg={skill.custom_svg}
                      brandColor={meta.brandColor}
                      size={22}
                    />
                    <span className="mt-1.5 text-[10px] font-medium text-[#E2E8F0] truncate w-full text-center">
                      {skill.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Ring Legend */}
          <div className="hidden md:flex absolute bottom-3 left-4 right-4 items-center justify-between text-[11px] font-mono text-[#64748B] pointer-events-none">
            <span>
              6 Elliptical Rings · {categories.filter((c) => c.is_published !== false).length || 15} Categories · Interactive 3D Depth
            </span>
            <span>
              {shouldAnimate ? 'ORBIT ACTIVE' : 'ORBIT PAUSED'} · {orbitSkills.length} NODES
            </span>
          </div>
        </div>

        {/* Active Technology Inspector Panel */}
        <div className="xl:col-span-4 rounded-3xl bg-[#050814] border border-[#164BFF]/40 p-6 flex flex-col justify-between backdrop-blur-xl shadow-xl">
          {activeSkill && activeSkillMeta ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <TechnologyIcon
                    name={activeSkill.name}
                    icon={activeSkill.icon}
                    iconProvider={activeSkill.icon_provider}
                    iconKey={activeSkill.icon_key}
                    customIconUrl={activeSkill.custom_icon_url}
                    customSvg={activeSkill.custom_svg}
                    brandColor={activeSkillMeta.brandColor}
                    size={32}
                    withBadge
                    badgeClassName="w-14 h-14 rounded-2xl"
                  />
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-widest text-[#B7FF00] block">
                      {activeCategoryName}
                    </span>
                    <h3 className="text-xl font-display font-bold text-white tracking-tight mt-0.5">
                      {activeSkill.name}
                    </h3>
                  </div>
                </div>

                {/* Honest Tool Status Badge */}
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-medium border shrink-0"
                  style={{
                    backgroundColor: statusStyle.bg,
                    borderColor: statusStyle.border,
                    color: statusStyle.text,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: statusStyle.dot }}
                  />
                  {activeStatus}
                </span>
              </div>

              <p className="text-sm text-white/75 leading-relaxed">
                {activeSkill.description ||
                  `${activeSkill.name} is part of NITROX Technology's multi-disciplinary agency workflow under ${activeCategoryName}.`}
              </p>

              {/* Assigned Team Members */}
              {activeAssignedMembers.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-white/70">
                    <Users className="w-3.5 h-3.5 text-[#B7FF00]" />
                    <span>Assigned Agency Specialists</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeAssignedMembers.map((member) => (
                      <span
                        key={member}
                        className="px-2.5 py-1 rounded-lg bg-[#164BFF]/25 border border-[#164BFF]/55 text-xs font-medium text-white"
                      >
                        {member}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Related Agency Projects */}
              {activeRelatedProjects.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-white/70">
                    <FolderKanban className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Powered Projects & Showcases</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeRelatedProjects.map((proj) => (
                      <span
                        key={proj}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/12 text-xs text-white/85"
                      >
                        {proj}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Ring & Icon Metadata */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-white/55">
                    Orbital Ring
                  </div>
                  <div className="text-sm font-semibold text-white mt-0.5">
                    Ring 0{activeSkill.orbit_ring || 1}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-white/55">
                    Ecosystem Status
                  </div>
                  <div className="text-sm font-semibold text-[#B7FF00] mt-0.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {activeStatus}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <Orbit className="w-8 h-8 text-[#B7FF00] mx-auto opacity-80" />
              <p className="font-display text-base font-bold text-white">
                No published technologies in orbit yet
              </p>
              <p className="text-xs text-white/70 max-w-xs mx-auto">
                Publish tools and skills from the Admin Panel to populate the interactive technology orbit.
              </p>
            </div>
          )}

          {/* Quick-Select Strip inside Inspector */}
          <div className="pt-5 mt-5 border-t border-white/10">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-white/60">
                Quick Inspect ({orbitSkills.length})
              </span>
              <span className="text-[11px] font-mono text-[#B7FF00] flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                Drag or click any icon
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-[128px] overflow-y-auto pr-1">
              {orbitSkills.map((sk) => {
                const isSelected = activeSkill?.id === sk.id;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveSkillId(sk.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
                      isSelected
                        ? 'bg-[#164BFF] text-white border-[#B7FF00] font-medium'
                        : 'bg-white/[0.04] text-white/75 hover:text-white border-white/10'
                    }`}
                  >
                    <TechnologyIcon
                      name={sk.name}
                      icon={sk.icon}
                      iconProvider={sk.icon_provider}
                      iconKey={sk.icon_key}
                      customIconUrl={sk.custom_icon_url}
                      customSvg={sk.custom_svg}
                      size={14}
                    />
                    <span>{sk.name}</span>
                  </button>
                );
              })}
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/order')}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#B7FF00] text-white hover:text-[#050814] font-mono font-bold text-xs uppercase tracking-wider border border-[#B7FF00]/50 transition-colors"
              >
                Request Service Using Selected Tools
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
