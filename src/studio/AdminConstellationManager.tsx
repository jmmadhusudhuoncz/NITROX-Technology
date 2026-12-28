import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Cpu,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { useSite } from '../context/SiteContext';
import { logStudioActivity } from '../lib/cmsService';
import { saveAdaptiveSiteSettings } from '../utils/schemaAdapter';
import {
  DEFAULT_CONSTELLATION_NODES,
  TECH_CONSTELLATION_DOMAINS,
  resolveConstellationNodes,
  type TechDomain,
} from '../utils/techGraph';
import type { ConstellationNodeConfig } from '../types/database';

export function AdminConstellationManager({
  onSaved,
}: {
  onSaved: () => Promise<void>;
}) {
  const { settings, projects } = useSite();

  const loadEditableNodes = (
    rawNodes: ConstellationNodeConfig[] | null | undefined
  ): ConstellationNodeConfig[] => {
    const source =
      Array.isArray(rawNodes) && rawNodes.length > 0
        ? rawNodes.map((n) => ({ ...n, is_published: n.is_published !== false }))
        : DEFAULT_CONSTELLATION_NODES;
    // Resolve canonical project links without dropping unpublished nodes
    return resolveConstellationNodes(
      source.map((n) => ({ ...n, is_published: true })),
      projects
    ).map((resolved, idx) => ({
      ...resolved,
      is_published: source[idx]?.is_published !== false,
    }));
  };

  const [nodes, setNodes] = useState<ConstellationNodeConfig[]>(() =>
    loadEditableNodes(settings.constellation_nodes)
  );
  const [selectedId, setSelectedId] = useState<string>(
    () => loadEditableNodes(settings.constellation_nodes)[0]?.id || ''
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    const resolved = loadEditableNodes(settings.constellation_nodes);
    setNodes(resolved);
    setSelectedId((prev) =>
      resolved.some((n) => n.id === prev) ? prev : resolved[0]?.id || ''
    );
  }, [settings.constellation_nodes, projects]);

  const activeNode = nodes.find((n) => n.id === selectedId) || nodes[0] || null;

  const updateNode = (id: string, patch: Partial<ConstellationNodeConfig>) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch } : n))
    );
  };

  const handleAddNode = () => {
    const nextOrder = nodes.length + 1;
    const newId = `node-custom-${Date.now()}`;
    const newNode: ConstellationNodeConfig = {
      id: newId,
      name: 'New Technology Capability',
      domain: 'Development',
      shortDescription:
        'Describe the production stack, engineering architecture, and deliverables for this technology node.',
      relatedSoftware: ['React', 'TypeScript'],
      responsibleMember: 'Madhu',
      responsibleDepartment: 'Programming & SEO Department',
      relatedProjects: [],
      x: 500,
      y: 260,
      accentColor: '#B7FF00',
      connections: [],
      is_published: true,
      display_order: nextOrder,
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedId(newId);
  };

  const handleMoveNode = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= nodes.length) return;
    const copy = [...nodes];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setNodes(copy.map((n, i) => ({ ...n, display_order: i + 1 })));
  };

  const handleDeleteNode = (id: string) => {
    const filtered = nodes
      .filter((n) => n.id !== id)
      .map((n, idx) => ({
        ...n,
        connections: n.connections.filter((cid) => cid !== id),
        display_order: idx + 1,
      }));
    setNodes(filtered);
    if (selectedId === id) {
      setSelectedId(filtered[0]?.id || '');
    }
  };

  const handleResetDefaults = () => {
    const defaults = resolveConstellationNodes(
      DEFAULT_CONSTELLATION_NODES,
      projects
    );
    setNodes(defaults);
    setSelectedId(defaults[0]?.id || '');
    setFeedback({
      type: 'ok',
      msg: 'Loaded default NITROX Constellation configuration. Click "Save Constellation Nodes" to publish.',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isSupabaseConfigured || !supabase) {
      setFeedback({ type: 'err', msg: 'Supabase client is not configured.' });
      return;
    }

    setSaving(true);
    const cleaned: ConstellationNodeConfig[] = nodes.map((n, idx) => ({
      ...n,
      name: n.name.trim() || 'Technology Node',
      shortDescription: n.shortDescription.trim(),
      responsibleMember: n.responsibleMember.trim() || 'NITROX Specialist',
      responsibleDepartment: n.responsibleDepartment.trim() || 'NITROX Engineering',
      x: Math.max(60, Math.min(940, Number(n.x) || 500)),
      y: Math.max(60, Math.min(460, Number(n.y) || 260)),
      display_order: idx + 1,
    }));

    const result = await saveAdaptiveSiteSettings({
      constellation_nodes: cleaned,
    });
    setSaving(false);

    if (!result.success) {
      setFeedback({
        type: 'err',
        msg: result.error || 'Failed to save Constellation Nodes.',
      });
      return;
    }

    await logStudioActivity(
      'update',
      'site_settings',
      'constellation_nodes',
      { node_count: cleaned.length }
    );
    await onSaved();
    setFeedback({
      type: 'ok',
      msg: 'Interactive Tech Constellation saved and synchronized with the public Skills & Tech Graph page.',
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#111820] border border-white/10 rounded-2xl p-5">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#B7FF00]" />
            <span>Interactive Tech Graph &amp; Skill Constellation Nodes</span>
          </h2>
          <p className="text-xs text-[#7C8794] mt-0.5">
            Manage clickable technology nodes, graph positions, specialist ownership, linked portfolio projects, and software stacks shown on /skills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleAddNode}
            className="px-3.5 py-2 bg-[#164BFF] hover:brightness-110 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Node</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-[#B7FF00] hover:brightness-105 text-[#050814] font-bold text-xs rounded-xl flex items-center gap-2 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Constellation Nodes'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-xs border ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/15 border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/15 border-[#EF4444]/30 text-[#EF4444]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Node List */}
        <div className="lg:col-span-5 bg-[#111820] border border-white/10 rounded-2xl p-4 space-y-2 max-h-[680px] overflow-y-auto">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#8C9BB8] px-1 pb-2 border-b border-white/10">
            Configured Nodes ({nodes.length})
          </div>

          {nodes.map((node, idx) => {
            const isSelected = activeNode?.id === node.id;
            const published = node.is_published !== false;
            return (
              <div
                key={node.id}
                className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-[#164BFF]/20 border-[#B7FF00]/60'
                    : 'bg-[#080D12] border-white/10 hover:border-white/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(node.id)}
                  className="text-left min-w-0 flex-1 space-y-1"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: node.accentColor || '#B7FF00' }}
                    />
                    <span className="text-xs font-bold text-white truncate">
                      {node.name}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[#8C9BB8] truncate">
                    {node.domain} · Lead: {node.responsibleMember} · ({node.x}, {node.y})
                  </p>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMoveNode(idx, -1)}
                    disabled={idx === 0}
                    title="Move up"
                    className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveNode(idx, 1)}
                    disabled={idx === nodes.length - 1}
                    title="Move down"
                    className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateNode(node.id, { is_published: !published })
                    }
                    title={published ? 'Hide node' : 'Publish node'}
                    className={`p-1.5 rounded ${
                      published
                        ? 'bg-[#22C55E]/15 text-[#22C55E]'
                        : 'bg-white/5 text-[#7C8794]'
                    }`}
                  >
                    {published ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(node.id)}
                    title="Delete node"
                    className="p-1.5 rounded bg-white/5 hover:bg-[#EF4444]/20 text-[#EF4444]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Node Editor */}
        <div className="lg:col-span-7 bg-[#111820] border border-white/10 rounded-2xl p-5 space-y-4">
          {activeNode ? (
            <>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="font-display text-sm font-bold text-[#B7FF00]">
                  Editing Node: {activeNode.name}
                </h3>
                <span className="text-[10px] font-mono text-[#7C8794]">
                  ID: {activeNode.id}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Technology / Node Name
                  </label>
                  <input
                    type="text"
                    value={activeNode.name}
                    onChange={(e) =>
                      updateNode(activeNode.id, { name: e.target.value })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Technology Domain
                  </label>
                  <select
                    value={activeNode.domain}
                    onChange={(e) =>
                      updateNode(activeNode.id, {
                        domain: e.target.value as TechDomain,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  >
                    {TECH_CONSTELLATION_DOMAINS.map((d) => (
                      <option key={d.domain} value={d.domain}>
                        {d.domain}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Accent Color (Hex)
                  </label>
                  <input
                    type="text"
                    value={activeNode.accentColor}
                    onChange={(e) =>
                      updateNode(activeNode.id, { accentColor: e.target.value })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs font-mono text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Specialist Lead Name
                  </label>
                  <input
                    type="text"
                    value={activeNode.responsibleMember}
                    onChange={(e) =>
                      updateNode(activeNode.id, {
                        responsibleMember: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Department Ownership
                  </label>
                  <input
                    type="text"
                    value={activeNode.responsibleDepartment}
                    onChange={(e) =>
                      updateNode(activeNode.id, {
                        responsibleDepartment: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Graph X Coordinate (60 – 940)
                  </label>
                  <input
                    type="number"
                    min={60}
                    max={940}
                    value={activeNode.x}
                    onChange={(e) =>
                      updateNode(activeNode.id, {
                        x: Number(e.target.value) || 500,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs font-mono text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Graph Y Coordinate (60 – 460)
                  </label>
                  <input
                    type="number"
                    min={60}
                    max={460}
                    value={activeNode.y}
                    onChange={(e) =>
                      updateNode(activeNode.id, {
                        y: Number(e.target.value) || 260,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs font-mono text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Capability Description
                  </label>
                  <textarea
                    rows={3}
                    value={activeNode.shortDescription}
                    onChange={(e) =>
                      updateNode(activeNode.id, {
                        shortDescription: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-1">
                    Production Stack Tools (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={activeNode.relatedSoftware.join('\n')}
                    onChange={(e) =>
                      updateNode(activeNode.id, {
                        relatedSoftware: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-2">
                    Linked Portfolio Projects
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {projects.map((p) => {
                      const checked = activeNode.relatedProjects.some(
                        (rp) => rp.slug === p.slug
                      );
                      return (
                        <label
                          key={p.id}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer flex items-center gap-1.5 ${
                            checked
                              ? 'bg-[#B7FF00]/15 border-[#B7FF00]/50 text-[#B7FF00]'
                              : 'bg-[#080D12] border-white/10 text-[#B8C2CC]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [
                                    ...activeNode.relatedProjects,
                                    { title: p.name, slug: p.slug },
                                  ]
                                : activeNode.relatedProjects.filter(
                                    (rp) => rp.slug !== p.slug
                                  );
                              updateNode(activeNode.id, {
                                relatedProjects: next,
                              });
                            }}
                          />
                          <span>{p.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-mono text-[#B8C2CC] mb-2">
                    Connected Constellation Nodes
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {nodes
                      .filter((n) => n.id !== activeNode.id)
                      .map((other) => {
                        const connected = activeNode.connections.includes(
                          other.id
                        );
                        return (
                          <label
                            key={other.id}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer flex items-center gap-1.5 ${
                              connected
                                ? 'bg-[#164BFF]/25 border-[#164BFF] text-white'
                                : 'bg-[#080D12] border-white/10 text-[#8C9BB8]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={connected}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...activeNode.connections, other.id]
                                  : activeNode.connections.filter(
                                      (cid) => cid !== other.id
                                    );
                                updateNode(activeNode.id, {
                                  connections: next,
                                });
                              }}
                            />
                            <span>{other.name}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#8C9BB8]">
              Select a node on the left or click &ldquo;Add Node&rdquo; to create one.
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
