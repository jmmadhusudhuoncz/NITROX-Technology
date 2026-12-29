import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Plus,
  Upload,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  FileText,
  ExternalLink,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Building2,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { fetchTableRowsWithStatus, logStudioActivity } from '../lib/cmsService';
import {
  executeAdaptiveDelete,
  executeAdaptiveUpsert,
  normalizeRowFromLiveDb,
  broadcastCmsUpdate,
} from '../utils/schemaAdapter';
import {
  WEBSITE_MEDIA_BUCKET,
  deleteMediaFromStorage,
  resolveWebsiteMediaUrl,
  uploadMediaWithFallback,
  verifyUploadedMediaReachable,
} from '../utils/storageHelper';
import { invalidateQueryCache } from '../utils/queryCache';
import { sanitizeImageSrc, sanitizeSafeUrl } from '../utils/svgSanitizer';
import { resolveMemberCanonicalSlug } from '../utils/memberProfile';
import {
  countAgencyWideCertificates,
  countCertificatesForMember,
  filterCertificatesByMember,
  inferCertificateFileType,
  resolveCertificateHolderMember,
} from '../utils/memberCertificates';
import type { Certificate, TeamMember } from '../types/database';

const CERTIFICATE_CATEGORIES = [
  'Programming',
  'Frontend',
  'Backend',
  'AI / ML',
  'Design',
  'Cybersecurity',
  'Marketing',
  'Cloud & DevOps',
  'Robotics',
  'Space Engineering',
  'Academic',
];

interface CertificateFormState {
  id?: string;
  team_member_id: string;
  title: string;
  issuing_organization: string;
  category: string;
  issue_date: string;
  expiration_date: string;
  credential_id: string;
  file_url: string;
  initial_file_url: string;
  file_type: 'image' | 'pdf' | 'link';
  verification_url: string;
  description: string;
  display_order: number;
  is_published: boolean;
}

function createEmptyCertificateForm(
  memberId: string,
  nextOrder: number
): CertificateFormState {
  return {
    team_member_id: memberId,
    title: '',
    issuing_organization: '',
    category: 'Programming',
    issue_date: '',
    expiration_date: '',
    credential_id: '',
    file_url: '',
    initial_file_url: '',
    file_type: 'image',
    verification_url: '',
    description: '',
    display_order: nextOrder,
    is_published: true,
  };
}

function formFromCertificate(
  cert: Certificate,
  members: TeamMember[]
): CertificateFormState {
  const matched = resolveCertificateHolderMember(cert, members);
  return {
    id: cert.id,
    team_member_id: matched?.id || cert.team_member_id || '',
    title: cert.title || '',
    issuing_organization: cert.issuing_organization || '',
    category: cert.category || 'Programming',
    issue_date: cert.issue_date || '',
    expiration_date: cert.expiration_date || '',
    credential_id: cert.credential_id || '',
    file_url: cert.file_url || '',
    initial_file_url: cert.file_url || '',
    file_type: inferCertificateFileType(
      cert.file_url,
      cert.verification_url,
      cert.file_type
    ),
    verification_url: cert.verification_url || '',
    description: cert.description || '',
    display_order: cert.display_order || 1,
    is_published: cert.is_published !== false,
  };
}

interface AdminTeamCertificatesPanelProps {
  members: TeamMember[];
  initialMemberId?: string | null;
  onChanged: () => Promise<void>;
}

export function AdminTeamCertificatesPanel({
  members,
  initialMemberId = null,
  onChanged,
}: AdminTeamCertificatesPanelProps) {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>(
    initialMemberId || 'all'
  );
  const [editing, setEditing] = useState<CertificateFormState | null>(null);
  const [previewCert, setPreviewCert] = useState<Certificate | null>(null);
  const [confirmDeleteCert, setConfirmDeleteCert] = useState<Certificate | null>(
    null
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    if (initialMemberId) {
      setSelectedMemberFilter(initialMemberId);
    }
  }, [initialMemberId]);

  const loadCertificates = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { rows, error } = await fetchTableRowsWithStatus<
      Record<string, unknown>
    >('certificates', 'display_order', true);
    setLoading(false);

    if (error) {
      setFeedback({ type: 'err', msg: `Could not load certificates: ${error}` });
      setCertificates([]);
      return;
    }

    const normalized = rows.map(
      (r, idx) =>
        normalizeRowFromLiveDb('certificates', {
          ...r,
          display_order:
            typeof r.display_order === 'number'
              ? r.display_order
              : Number(r.display_order) || idx + 1,
        }) as unknown as Certificate
    );
    normalized.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    setCertificates(normalized);
  }, []);

  useEffect(() => {
    void loadCertificates();
  }, [loadCertificates]);

  const filteredCertificates = useMemo(
    () =>
      filterCertificatesByMember(certificates, members, selectedMemberFilter),
    [certificates, members, selectedMemberFilter]
  );

  const agencyWideCount = useMemo(
    () => countAgencyWideCertificates(certificates),
    [certificates]
  );

  const openUploadForMember = (memberId: string) => {
    setFeedback(null);
    setEditing(
      createEmptyCertificateForm(memberId, certificates.length + 1)
    );
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file || !editing) return;
    setUploading(true);
    setFeedback(null);

    const upRes = await uploadMediaWithFallback(file, {
      preferredBucket: WEBSITE_MEDIA_BUCKET,
      folder: 'certificates',
    });

    if (!upRes.success || !upRes.publicUrl) {
      setUploading(false);
      setFeedback({
        type: 'err',
        msg: upRes.error || 'Certificate upload failed.',
      });
      return;
    }

    const reach = await verifyUploadedMediaReachable(upRes.publicUrl);
    setUploading(false);

    if (!reach.reachable) {
      await deleteMediaFromStorage(upRes.publicUrl);
      setFeedback({
        type: 'err',
        msg:
          reach.error ||
          'Uploaded certificate URL could not be verified as publicly readable.',
      });
      return;
    }

    const inferredType = inferCertificateFileType(
      upRes.publicUrl,
      editing.verification_url,
      file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
        ? 'pdf'
        : 'image'
    );

    setEditing((prev) =>
      prev
        ? {
            ...prev,
            file_url: upRes.publicUrl || '',
            file_type: inferredType,
          }
        : prev
    );

    setFeedback({
      type: 'ok',
      msg: `Uploaded ${
        inferredType === 'pdf' ? 'PDF certificate' : 'certificate image'
      } to "${upRes.bucketUsed || WEBSITE_MEDIA_BUCKET}". Fill in the title & click Save Certificate to publish.`,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    if (!editing.title.trim() || !editing.issuing_organization.trim()) {
      setFeedback({
        type: 'err',
        msg: 'Certificate title and issuing organization are required.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const assignedMember = editing.team_member_id
      ? members.find((m) => m.id === editing.team_member_id) || null
      : null;

    const resolvedFileUrl = editing.file_url.trim()
      ? resolveWebsiteMediaUrl(editing.file_url.trim(), WEBSITE_MEDIA_BUCKET)
      : '';
    const resolvedFileType = inferCertificateFileType(
      resolvedFileUrl,
      editing.verification_url,
      editing.file_type
    );

    const payload: Record<string, unknown> = {
      title: editing.title.trim(),
      issuing_organization: editing.issuing_organization.trim(),
      category: editing.category || 'Programming',
      issue_date: editing.issue_date.trim() || null,
      expiration_date: editing.expiration_date.trim() || null,
      credential_id: editing.credential_id.trim() || null,
      file_url: resolvedFileUrl || null,
      file_type: resolvedFileType,
      verification_url: editing.verification_url.trim() || null,
      description: editing.description.trim() || null,
      team_member_id: assignedMember ? assignedMember.id : null,
      team_member_name: assignedMember ? assignedMember.full_name : null,
      team_member_slug: assignedMember
        ? resolveMemberCanonicalSlug(assignedMember)
        : null,
      display_order: Number(editing.display_order) || 1,
      is_published: editing.is_published,
      updated_at: new Date().toISOString(),
    };

    const res = await executeAdaptiveUpsert('certificates', payload, editing.id);

    if (!res.success) {
      if (resolvedFileUrl && resolvedFileUrl !== editing.initial_file_url) {
        await deleteMediaFromStorage(resolvedFileUrl);
      }
      setSaving(false);
      setFeedback({
        type: 'err',
        msg: res.error || 'Could not save certificate.',
      });
      return;
    }

    const savedId = String(res.data?.id || editing.id || '');
    if (
      editing.initial_file_url &&
      editing.initial_file_url !== resolvedFileUrl
    ) {
      await deleteMediaFromStorage(editing.initial_file_url);
    }

    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('certificates', editing.id ? 'update' : 'create');
    await logStudioActivity(
      editing.id ? 'update' : 'create',
      'certificates',
      savedId,
      {
        team_member_id: assignedMember?.id || null,
        team_member_name: assignedMember?.full_name || 'Agency-Wide',
      }
    );

    setSaving(false);
    setEditing(null);
    await loadCertificates();
    await onChanged();
    setFeedback({
      type: 'ok',
      msg: assignedMember
        ? `Certificate saved for ${assignedMember.full_name} and synced to /certificates & /team/${resolveMemberCanonicalSlug(assignedMember)}.`
        : 'Agency-wide certificate saved and synced to /certificates.',
    });
  };

  const handleTogglePublish = async (cert: Certificate) => {
    const res = await executeAdaptiveUpsert(
      'certificates',
      {
        ...cert,
        is_published: !cert.is_published,
      },
      cert.id
    );
    if (!res.success) {
      setFeedback({
        type: 'err',
        msg: res.error || 'Could not update certificate status.',
      });
      return;
    }
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('certificates', 'update');
    await logStudioActivity('toggle_publish', 'certificates', cert.id);
    await loadCertificates();
    await onChanged();
  };

  const handleDelete = async (cert: Certificate) => {
    setConfirmDeleteCert(null);
    const res = await executeAdaptiveDelete('certificates', cert.id);
    if (!res.success) {
      setFeedback({
        type: 'err',
        msg: res.error || 'Could not delete certificate.',
      });
      return;
    }
    if (editing?.id === cert.id) {
      setEditing(null);
    }
    if (cert.file_url) {
      await deleteMediaFromStorage(cert.file_url);
    }
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('certificates', 'delete');
    await logStudioActivity('delete', 'certificates', cert.id);
    await loadCertificates();
    await onChanged();
    setFeedback({
      type: 'ok',
      msg: `Removed certificate "${cert.title}".`,
    });
  };

  return (
    <div
      data-testid="admin-team-certificates-panel"
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
            <Award className="w-6 h-6 text-[#B7FF00]" />
            <span>Team Certificates &amp; Credentials Upload</span>
          </h2>
          <p className="text-xs text-[#9AA7B4] mt-1">
            All NITROX team members appear below. Click any member to filter their credentials or upload a new certificate (PNG, JPG, WebP, or PDF) directly to their profile and the public{' '}
            <code className="text-[#B7FF00]">/certificates</code> vault.
          </p>
        </div>

        <button
          type="button"
          data-testid="admin-add-certificate-btn"
          onClick={() =>
            openUploadForMember(
              selectedMemberFilter !== 'all' && selectedMemberFilter !== 'agency'
                ? selectedMemberFilter
                : members[0]?.id || ''
            )
          }
          className="px-4 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Upload Certificate</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-center gap-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444]'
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

      {/* All Team Members Roster Cards for Certificate Assignment & Upload */}
      <div className="bg-[#111820] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#B7FF00]" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              All Team Members ({members.length}) &amp; Agency Vault
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedMemberFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                selectedMemberFilter === 'all'
                  ? 'bg-[#164BFF] text-white'
                  : 'bg-[#080D12] text-[#9AA7B4] hover:text-white border border-white/10'
              }`}
            >
              All ({certificates.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedMemberFilter('agency')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                selectedMemberFilter === 'agency'
                  ? 'bg-[#164BFF] text-white'
                  : 'bg-[#080D12] text-[#9AA7B4] hover:text-white border border-white/10'
              }`}
            >
              <Building2 className="w-3 h-3" />
              <span>Agency-Wide ({agencyWideCount})</span>
            </button>
          </div>
        </div>

        {members.length === 0 ? (
          <p className="text-xs text-[#9AA7B4] py-3">
            No team members found yet. Add team members in the &ldquo;Team Roster &amp; Member Profiles&rdquo; tab, or upload an Agency-Wide certificate above.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {members.map((member) => {
              const memberCertCount = countCertificatesForMember(
                certificates,
                member
              );
              const isSelected = selectedMemberFilter === member.id;
              const avatar = member.avatar_url
                ? sanitizeImageSrc(member.avatar_url)
                : null;
              const firstToken =
                member.full_name.replace(/^(mr|ms|mrs|dr|md)\.?\s+/i, '').split(/\s+/)[0] ||
                member.full_name;

              return (
                <div
                  key={member.id}
                  data-testid={`team-cert-member-card-${resolveMemberCanonicalSlug(member)}`}
                  className={`rounded-xl border p-3.5 transition-all flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#164BFF]/20 border-[#B7FF00]/70 shadow-sm'
                      : 'bg-[#080D12] border-white/10 hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedMemberFilter(isSelected ? 'all' : member.id)
                    }
                    className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                  >
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={member.full_name}
                        className="w-11 h-11 rounded-xl object-cover border border-[#B7FF00]/40 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-[#111820] border border-white/15 text-[#B7FF00] flex items-center justify-center font-display text-xs font-bold shrink-0">
                        {member.full_name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {member.full_name}
                      </p>
                      <p className="text-[10px] font-mono text-[#B7FF00] truncate">
                        {member.department || member.role_title}
                      </p>
                      <p className="text-[10px] font-mono text-[#9AA7B4] mt-0.5">
                        {memberCertCount}{' '}
                        {memberCertCount === 1 ? 'Certificate' : 'Certificates'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openUploadForMember(member.id)}
                    aria-label={`Upload certificate for ${member.full_name}`}
                    className="px-2.5 py-1.5 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] font-bold text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload ({firstToken})</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload / Add / Edit Certificate Form */}
      {editing && (
        <form
          onSubmit={handleSave}
          data-testid="admin-certificate-editor-form"
          className="bg-[#111820] border border-[#B7FF00]/45 rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#B7FF00]">
                {editing.id
                  ? `Edit Certificate — ${editing.title || 'Credential'}`
                  : 'Upload New Certificate / Credential'}
              </h3>
              <p className="text-[11px] text-[#9AA7B4]">
                Uploads directly to Supabase Storage ({WEBSITE_MEDIA_BUCKET}) and publishes to{' '}
                <code className="text-white">/certificates</code> + the selected member&apos;s{' '}
                <code className="text-white">/team/:slug</code> profile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Close certificate form"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#B8C2CC]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Team Member Selector */}
            <div className="sm:col-span-2">
              <label
                htmlFor="cert-member-select"
                className="block text-xs font-mono font-bold text-[#B7FF00] mb-1.5"
              >
                Assign to Team Member (All Team Members Listed) *
              </label>
              <select
                id="cert-member-select"
                value={editing.team_member_id}
                onChange={(e) =>
                  setEditing({ ...editing, team_member_id: e.target.value })
                }
                className="w-full px-3.5 py-2.5 bg-[#080D12] border border-[#164BFF]/60 rounded-lg text-xs text-white font-semibold"
              >
                <option value="">
                  NITROX Technology (Agency-Wide Credential)
                </option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} — {m.department || m.role_title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Certificate / Credential Title *
              </label>
              <input
                type="text"
                required
                value={editing.title}
                onChange={(e) =>
                  setEditing({ ...editing, title: e.target.value })
                }
                placeholder="e.g. AWS Certified Solutions Architect"
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Issuing Organization *
              </label>
              <input
                type="text"
                required
                value={editing.issuing_organization}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    issuing_organization: e.target.value,
                  })
                }
                placeholder="e.g. Amazon Web Services / Google / Coursera"
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Category
              </label>
              <select
                value={editing.category}
                onChange={(e) =>
                  setEditing({ ...editing, category: e.target.value })
                }
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              >
                {CERTIFICATE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Credential Format
              </label>
              <select
                value={editing.file_type}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    file_type: e.target.value as 'image' | 'pdf' | 'link',
                  })
                }
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              >
                <option value="image">Certificate Image (PNG / JPG / WebP)</option>
                <option value="pdf">PDF Document</option>
                <option value="link">External Verification Link Only</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Issue Date
              </label>
              <input
                type="text"
                value={editing.issue_date}
                onChange={(e) =>
                  setEditing({ ...editing, issue_date: e.target.value })
                }
                placeholder="e.g. Jan 2025"
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Expiration Date (Optional)
              </label>
              <input
                type="text"
                value={editing.expiration_date}
                onChange={(e) =>
                  setEditing({ ...editing, expiration_date: e.target.value })
                }
                placeholder="e.g. Jan 2028 or Does Not Expire"
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Credential ID (Optional)
              </label>
              <input
                type="text"
                value={editing.credential_id}
                onChange={(e) =>
                  setEditing({ ...editing, credential_id: e.target.value })
                }
                placeholder="e.g. CERT-2025-8812"
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                External Verification URL (Optional)
              </label>
              <input
                type="url"
                value={editing.verification_url}
                onChange={(e) =>
                  setEditing({ ...editing, verification_url: e.target.value })
                }
                placeholder="https://verify.issuer.org/..."
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            {/* File Upload Area */}
            <div className="sm:col-span-2 space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-mono font-bold text-[#B7FF00]">
                  Upload Certificate File (Image PNG/JPG/WebP or PDF Document)
                </label>
                <span className="text-[10px] font-mono text-[#9AA7B4]">
                  Bucket: {WEBSITE_MEDIA_BUCKET}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={editing.file_url}
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    setEditing({
                      ...editing,
                      file_url: nextUrl,
                      file_type: inferCertificateFileType(
                        nextUrl,
                        editing.verification_url,
                        editing.file_type
                      ),
                    });
                  }}
                  placeholder="https://... or click Upload File"
                  className="flex-1 min-w-[220px] px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
                />
                <label className="px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#123FE0] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>
                    {uploading
                      ? 'Uploading...'
                      : editing.file_url
                      ? 'Replace File'
                      : 'Upload Image / PDF'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf"
                    onChange={(e) =>
                      void handleFileUpload(e.target.files?.[0] || null)
                    }
                    className="hidden"
                  />
                </label>
                {editing.file_url && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({ ...editing, file_url: '' })
                    }
                    className="px-3 py-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-[#9AA7B4] hover:text-red-400 text-xs font-mono"
                  >
                    Clear File
                  </button>
                )}
              </div>

              {editing.file_url && (
                <div className="p-3 rounded-xl bg-[#080D12] border border-white/10 flex items-center gap-3">
                  {editing.file_type === 'pdf' ||
                  /\.pdf(\?.*)?$/i.test(editing.file_url) ? (
                    <div className="w-12 h-12 rounded-xl bg-[#164BFF]/25 border border-[#164BFF]/50 text-[#B7FF00] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                  ) : (
                    <img
                      src={resolveWebsiteMediaUrl(
                        editing.file_url,
                        WEBSITE_MEDIA_BUCKET
                      )}
                      alt={editing.title || 'Certificate preview'}
                      className="w-16 h-12 rounded-lg object-cover border border-[#B7FF00]/40 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">
                      {editing.file_type === 'pdf'
                        ? 'PDF Certificate Ready'
                        : 'Certificate Image Ready'}
                    </p>
                    <p className="text-[11px] font-mono text-[#9AA7B4] truncate">
                      {editing.file_url}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Description / Scope Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={editing.description}
                onChange={(e) =>
                  setEditing({ ...editing, description: e.target.value })
                }
                placeholder="Brief details of what this certification validates..."
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-[#B8C2CC] mb-1">
                Display Order
              </label>
              <input
                type="number"
                min={1}
                value={editing.display_order}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    display_order: parseInt(e.target.value, 10) || 1,
                  })
                }
                className="w-full px-3.5 py-2 bg-[#080D12] border border-white/15 rounded-lg text-xs text-white"
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.is_published}
                  onChange={(e) =>
                    setEditing({ ...editing, is_published: e.target.checked })
                  }
                  className="accent-[#B7FF00] w-4 h-4"
                />
                <span className="font-semibold">
                  Published on /certificates &amp; Member Profile
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#B8C2CC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#080D12] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? 'Saving Certificate...'
                  : editing.id
                  ? 'Update Certificate'
                  : 'Save & Publish Certificate'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Delete Confirmation */}
      {confirmDeleteCert && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-between gap-3 text-xs text-red-200">
          <span>
            Delete certificate <strong>{confirmDeleteCert.title}</strong>?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteCert(null)}
              className="px-3 py-1 rounded bg-white/10 text-white font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDelete(confirmDeleteCert)}
              className="px-3 py-1 rounded bg-red-600 text-white font-semibold"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Certificates List */}
      <div className="bg-[#111820] border border-white/10 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#9AA7B4]">
            Loading team certificates &amp; credentials from Supabase...
          </div>
        ) : filteredCertificates.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#164BFF]/20 border border-[#164BFF]/40 text-[#B7FF00] flex items-center justify-center mx-auto">
              <Award className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-white">
              {selectedMemberFilter === 'all'
                ? 'No certificates uploaded yet'
                : 'No certificates uploaded for this selection yet'}
            </p>
            <p className="text-xs text-[#9AA7B4] max-w-md mx-auto">
              Click any member&apos;s &ldquo;Upload&rdquo; button above (or &ldquo;Upload Certificate&rdquo;) to add an official PNG, JPG, WebP, or PDF credential.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {filteredCertificates.map((cert) => {
              const holder = resolveCertificateHolderMember(cert, members);
              const holderLabel =
                holder?.full_name ||
                cert.team_member_name ||
                'NITROX Technology (Agency-Wide)';
              const isPdf =
                cert.file_type === 'pdf' ||
                /\.pdf(\?.*)?$/i.test(cert.file_url || '');

              return (
                <div
                  key={cert.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    {cert.file_url && !isPdf && cert.file_type === 'image' ? (
                      <button
                        type="button"
                        onClick={() => setPreviewCert(cert)}
                        className="w-16 h-14 rounded-xl overflow-hidden bg-[#080D12] border border-[#B7FF00]/35 shrink-0 cursor-pointer"
                      >
                        <img
                          src={resolveWebsiteMediaUrl(
                            cert.file_url,
                            WEBSITE_MEDIA_BUCKET
                          )}
                          alt={cert.title}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => cert.file_url && setPreviewCert(cert)}
                        className="w-16 h-14 rounded-xl bg-[#080D12] border border-white/15 text-[#B7FF00] flex flex-col items-center justify-center gap-0.5 shrink-0 cursor-pointer"
                      >
                        {isPdf ? (
                          <>
                            <FileText className="w-5 h-5" />
                            <span className="text-[9px] font-mono font-bold">
                              PDF
                            </span>
                          </>
                        ) : (
                          <Award className="w-5 h-5" />
                        )}
                      </button>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-sm font-bold text-white">
                          {cert.title}
                        </h4>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#164BFF]/25 text-white">
                          {cert.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                            cert.is_published
                              ? 'bg-[#B7FF00]/20 text-[#B7FF00]'
                              : 'bg-white/10 text-[#9AA7B4]'
                          }`}
                        >
                          {cert.is_published ? 'Published' : 'Draft'}
                        </span>
                      </div>

                      <p className="text-xs text-[#9AA7B4]">
                        Issued by{' '}
                        <span className="text-white font-semibold">
                          {cert.issuing_organization}
                        </span>
                        {cert.issue_date ? ` · ${cert.issue_date}` : ''}
                        {cert.expiration_date
                          ? ` · Expires ${cert.expiration_date}`
                          : ''}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-[#080D12] border border-[#B7FF00]/30 text-[#B7FF00]">
                          Holder: {holderLabel}
                        </span>
                        {cert.credential_id && (
                          <span className="text-[#9AA7B4]">
                            ID: {cert.credential_id}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {cert.file_url && (
                      <button
                        type="button"
                        onClick={() => setPreviewCert(cert)}
                        aria-label={`Preview ${cert.title}`}
                        title="Preview Certificate"
                        className="p-2 rounded-lg bg-[#164BFF]/20 hover:bg-[#164BFF] text-white cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleTogglePublish(cert)}
                      aria-label={`Toggle publish for ${cert.title}`}
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#B7FF00]"
                    >
                      {cert.is_published ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setEditing(formFromCertificate(cert, members));
                      }}
                      aria-label={`Edit ${cert.title}`}
                      className="p-2 rounded-lg bg-white/5 hover:bg-[#B7FF00] text-white hover:text-[#080D12]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCert(cert)}
                      aria-label={`Delete ${cert.title}`}
                      className="p-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* In-Admin Image / PDF Lightbox Preview */}
      {previewCert &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] bg-[#050814]/88 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setPreviewCert(null)}
          >
            <div
              className="rounded-3xl bg-[#050814] text-white border border-[#164BFF]/50 max-w-3xl w-full p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-white">
                    {previewCert.title}
                  </h3>
                  <p className="text-xs text-white/70">
                    {previewCert.issuing_organization}
                    {previewCert.issue_date
                      ? ` · Issued ${previewCert.issue_date}`
                      : ''}
                    {previewCert.expiration_date
                      ? ` · Expires ${previewCert.expiration_date}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewCert(null)}
                  aria-label="Close certificate preview"
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {previewCert.file_url && (
                <div className="rounded-2xl overflow-hidden bg-black max-h-[65vh] flex items-center justify-center border border-white/10">
                  {previewCert.file_type === 'pdf' ||
                  /\.pdf(\?.*)?$/i.test(previewCert.file_url) ? (
                    <iframe
                      src={resolveWebsiteMediaUrl(
                        previewCert.file_url,
                        WEBSITE_MEDIA_BUCKET
                      )}
                      title={previewCert.title}
                      className="w-full h-[60vh] bg-white"
                    />
                  ) : (
                    <img
                      src={resolveWebsiteMediaUrl(
                        previewCert.file_url,
                        WEBSITE_MEDIA_BUCKET
                      )}
                      alt={previewCert.title}
                      className="max-h-[60vh] w-auto object-contain"
                    />
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2 text-xs text-[#B7FF00] font-mono">
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {previewCert.credential_id
                      ? `ID: ${previewCert.credential_id}`
                      : 'Verified NITROX Credential'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {previewCert.verification_url && (
                    <a
                      href={sanitizeSafeUrl(previewCert.verification_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold border border-white/20 text-white hover:border-[#B7FF00]"
                    >
                      <span>Verify Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {previewCert.file_url && (
                    <a
                      href={resolveWebsiteMediaUrl(
                        previewCert.file_url,
                        WEBSITE_MEDIA_BUCKET
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold bg-[#B7FF00] text-[#050814]"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Open Original File</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
