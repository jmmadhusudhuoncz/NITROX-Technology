import { supabase, isSupabaseConfigured } from './supabaseClient';
import type {
  CustomizationRequestStatus,
  Project,
  ProjectCategory,
  ProjectCustomizationRequest,
  ServiceOrder,
} from '../types/database';
import {
  executeAdaptiveDelete,
  executeAdaptiveUpsert,
  broadcastCmsUpdate,
  isTableAvailableInLiveDb,
  markTableMissingInLiveDb,
  verifyMutationAffectedRow,
} from '../utils/schemaAdapter';
import {
  deleteMediaFromStorage,
  uploadMediaWithFallback,
  validateUploadFileSecurity,
  WEBSITE_MEDIA_BUCKET,
} from '../utils/storageHelper';
import { verifyFileMagicBytes } from '../utils/securityHardening';
import {
  generateCustomizationRequestCode,
  slugifyProjectIdentifier,
  validateCustomizationDraft,
  type CustomizationFormDraft,
} from '../utils/projectShowcase';
import { invalidateQueryCache } from '../utils/queryCache';
import { submitServiceOrder, logStudioActivity } from './cmsService';
import { uploadGuestReferenceAttachment } from './guestOrderService';

const CUSTOMIZATION_SESSION_CACHE_KEY = 'nitrox_client_customization_requests_v1';

function sanitizePlain(text: string | null | undefined, maxLen = 2000): string {
  if (!text) return '';
  return text.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function readCachedClientRequests(): ProjectCustomizationRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(CUSTOMIZATION_SESSION_CACHE_KEY);
    return raw ? (JSON.parse(raw) as ProjectCustomizationRequest[]) : [];
  } catch {
    return [];
  }
}

function writeCachedClientRequests(list: ProjectCustomizationRequest[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(CUSTOMIZATION_SESSION_CACHE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

/* ============================================================================
   1. CLIENT PRIVATE REFERENCE FILE UPLOAD (PRIVATE BUCKET ONLY)
   ============================================================================ */

export async function uploadCustomizationReferenceFile(file: File): Promise<{
  success: boolean;
  storagePath?: string;
  fileName?: string;
  bucket?: string;
  error?: string;
}> {
  const res = await uploadGuestReferenceAttachment(file);
  if (!res.ok) {
    return {
      success: false,
      error: res.error || 'Could not upload private reference file.',
    };
  }
  return {
    success: true,
    storagePath: res.attachment.storagePath,
    fileName: res.attachment.fileName,
    bucket: res.attachment.bucket,
  };
}

export async function getSignedCustomizationAttachmentUrl(
  storagePath: string,
  bucket = 'private-attachments'
): Promise<{ url?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { error: 'Supabase storage is not configured.' };
  }
  const cleanPath = storagePath.trim();
  if (!cleanPath || cleanPath.includes('..')) {
    return { error: 'Invalid storage path.' };
  }
  const res = await supabase.storage.from(bucket).createSignedUrl(cleanPath, 300);
  if (res.error || !res.data?.signedUrl) {
    return { error: res.error?.message || 'Could not generate secure download link.' };
  }
  return { url: res.data.signedUrl };
}

/* ============================================================================
   2. CLIENT PROJECT CUSTOMIZATION REQUESTS (AUTH REQUIRED + RLS)
   ============================================================================ */

export async function submitProjectCustomizationRequest(input: {
  project_id?: string | null;
  draft: CustomizationFormDraft;
  reference_file_path?: string | null;
  reference_file_name?: string | null;
  reference_file_bucket?: string | null;
}): Promise<{
  success: boolean;
  request?: ProjectCustomizationRequest;
  error?: string;
}> {
  const validation = validateCustomizationDraft(input.draft);
  if (!validation.valid) {
    return {
      success: false,
      error: Object.values(validation.errors)[0] || 'Please fix the highlighted fields.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase is not configured. Please connect Supabase to submit customization requests.',
    };
  }

  const { data: authData, error: authErr } = await supabase.auth.getUser();
  if (authErr || !authData?.user?.id) {
    return {
      success: false,
      error: 'Please sign in or register a free Client Account before submitting your project customization request.',
    };
  }

  const user = authData.user;
  const requestCode = generateCustomizationRequestCode();
  const nowIso = new Date().toISOString();

  const payload = {
    request_code: requestCode,
    project_id: input.project_id || null,
    project_slug: sanitizePlain(input.draft.project_slug, 120),
    project_name: sanitizePlain(input.draft.project_name, 180),
    client_user_id: user.id,
    client_name: sanitizePlain(input.draft.client_name, 120),
    client_email: input.draft.client_email.trim().toLowerCase(),
    client_phone: sanitizePlain(input.draft.client_phone, 40) || null,
    company_name: sanitizePlain(input.draft.company_name, 140) || null,
    project_type: sanitizePlain(input.draft.project_type, 120),
    desired_features: input.draft.desired_features.map((f) => sanitizePlain(f, 120)).filter(Boolean),
    preferred_technologies: input.draft.preferred_technologies.map((t) => sanitizePlain(t, 80)).filter(Boolean),
    design_preferences: sanitizePlain(input.draft.design_preferences, 300) || null,
    additional_functionality: sanitizePlain(input.draft.additional_functionality, 1000) || null,
    required_modifications: sanitizePlain(input.draft.required_modifications, 1000) || null,
    reference_url: sanitizePlain(input.draft.reference_url, 300) || null,
    reference_file_path: input.reference_file_path || null,
    reference_file_name: input.reference_file_name || null,
    reference_file_bucket: input.reference_file_bucket || 'private-attachments',
    budget_range: sanitizePlain(input.draft.budget_range, 100),
    expected_timeline: sanitizePlain(input.draft.expected_timeline, 100),
    requirements_notes: sanitizePlain(input.draft.requirements_notes, 3000),
    additional_message: sanitizePlain(input.draft.additional_message, 2000) || null,
    status: 'pending' as CustomizationRequestStatus,
    quotation_amount: null,
    quotation_currency: 'USD',
    quotation_notes: null,
    admin_response: null,
    admin_internal_notes: null,
    converted_order_id: null,
    converted_order_code: null,
  };

  if (isTableAvailableInLiveDb('project_customization_requests')) {
    const res = await supabase
      .from('project_customization_requests')
      .insert(payload)
      .select('*')
      .maybeSingle();

    if (
      res.error &&
      (res.error.code === 'PGRST205' ||
        res.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('project_customization_requests');
    } else {
      const verified = verifyMutationAffectedRow('insert', 'project_customization_requests', res);
      if (!verified.ok) {
        return { success: false, error: verified.error };
      }
      const saved = verified.data as unknown as ProjectCustomizationRequest;
      writeCachedClientRequests([saved, ...readCachedClientRequests()]);
      return { success: true, request: saved };
    }
  }

  // Verified fallback before Migration 025 is executed: persist structured customization
  // into `contact_enquiries` (core live table) so Admin Desk immediately receives the request
  // and nothing is ever silently lost.
  const structuredSummary = [
    `[PROJECT CUSTOMIZATION REQUEST: ${requestCode}]`,
    `Selected Project: ${payload.project_name} (${payload.project_slug})`,
    `Project Type: ${payload.project_type}`,
    `Client User ID: ${payload.client_user_id}`,
    payload.company_name ? `Company: ${payload.company_name}` : null,
    payload.desired_features.length > 0
      ? `Desired Features: ${payload.desired_features.join(', ')}`
      : null,
    payload.preferred_technologies.length > 0
      ? `Preferred Technologies: ${payload.preferred_technologies.join(', ')}`
      : null,
    payload.design_preferences ? `Design Preferences: ${payload.design_preferences}` : null,
    payload.additional_functionality
      ? `Additional Functionality: ${payload.additional_functionality}`
      : null,
    payload.required_modifications
      ? `Required Modifications: ${payload.required_modifications}`
      : null,
    payload.reference_url ? `Reference URL: ${payload.reference_url}` : null,
    payload.reference_file_name
      ? `Private Reference File: ${payload.reference_file_name} (${payload.reference_file_path})`
      : null,
    `Budget Range: ${payload.budget_range}`,
    `Expected Timeline: ${payload.expected_timeline}`,
    `Requirements: ${payload.requirements_notes}`,
    payload.additional_message ? `Additional Message: ${payload.additional_message}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const enquiryRes = await supabase
    .from('contact_enquiries')
    .insert({
      name: payload.client_name,
      email: payload.client_email,
      phone: payload.client_phone,
      subject: `Project Customization: ${payload.project_name} (${requestCode})`,
      message: structuredSummary,
      enquiry_status: 'new',
    })
    .select('id, created_at')
    .maybeSingle();

  const verifiedEnquiry = verifyMutationAffectedRow('insert', 'contact_enquiries', enquiryRes);
  if (!verifiedEnquiry.ok) {
    return {
      success: false,
      error: `Could not persist customization request in Supabase: ${verifiedEnquiry.error}`,
    };
  }

  const savedRecord: ProjectCustomizationRequest = {
    ...payload,
    id: String((verifiedEnquiry.data as Record<string, unknown>).id || `cust-${Date.now()}`),
    created_at: nowIso,
    updated_at: nowIso,
  };
  writeCachedClientRequests([savedRecord, ...readCachedClientRequests()]);
  return { success: true, request: savedRecord };
}

export async function fetchClientCustomizationRequests(
  userId?: string,
  userEmail?: string
): Promise<ProjectCustomizationRequest[]> {
  if (!userId && !userEmail) return [];

  const cached = readCachedClientRequests().filter(
    (r) =>
      (userId && r.client_user_id === userId) ||
      (userEmail && r.client_email.toLowerCase() === userEmail.toLowerCase())
  );

  if (!isSupabaseConfigured || !supabase) return cached;

  if (isTableAvailableInLiveDb('project_customization_requests')) {
    const res = await supabase
      .from('project_customization_requests')
      .select('*')
      .eq('client_user_id', userId || '')
      .order('created_at', { ascending: false });

    if (!res.error && Array.isArray(res.data)) {
      const remote = res.data as unknown as ProjectCustomizationRequest[];
      const seen = new Set(remote.map((r) => r.request_code));
      return [...remote, ...cached.filter((c) => !seen.has(c.request_code))];
    }
    if (
      res.error &&
      (res.error.code === 'PGRST205' ||
        res.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('project_customization_requests');
    }
  }

  return cached;
}

/* ============================================================================
   3. ADMIN CUSTOMIZATION REQUEST MANAGEMENT & ORDER CONVERSION
   ============================================================================ */

export async function fetchAllCustomizationRequests(): Promise<{
  requests: ProjectCustomizationRequest[];
  source: 'dedicated_table' | 'contact_enquiries_fallback';
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return { requests: [], source: 'contact_enquiries_fallback', error: 'Supabase not configured.' };
  }

  if (isTableAvailableInLiveDb('project_customization_requests')) {
    const res = await supabase
      .from('project_customization_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (!res.error && Array.isArray(res.data)) {
      return {
        requests: res.data as unknown as ProjectCustomizationRequest[],
        source: 'dedicated_table',
      };
    }
    if (
      res.error &&
      (res.error.code === 'PGRST205' ||
        res.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('project_customization_requests');
    } else if (res.error) {
      return {
        requests: [],
        source: 'dedicated_table',
        error: res.error.message,
      };
    }
  }

  // Fallback parse from contact_enquiries for records submitted before Migration 025
  const enqRes = await supabase
    .from('contact_enquiries')
    .select('*')
    .ilike('subject', 'Project Customization:%')
    .order('created_at', { ascending: false });

  if (enqRes.error || !Array.isArray(enqRes.data)) {
    return {
      requests: [],
      source: 'contact_enquiries_fallback',
      error: enqRes.error?.message,
    };
  }

  const parsed: ProjectCustomizationRequest[] = enqRes.data.map((row: Record<string, unknown>) => {
    const msg = String(row.message || '');
    const extract = (label: string): string => {
      const m = msg.match(new RegExp(`^${label}:\\s*(.+)$`, 'm'));
      return m ? m[1].trim() : '';
    };
    const codeMatch = msg.match(/\[PROJECT CUSTOMIZATION REQUEST:\s*([^\]]+)\]/);
    const subj = String(row.subject || '');
    const projMatch = extract('Selected Project').match(/^(.+?)\s*\(([^)]+)\)$/);
    const rawStatus = String(row.enquiry_status || row.status || 'new');
    const mappedStatus: CustomizationRequestStatus =
      rawStatus === 'completed'
        ? 'converted_to_order'
        : rawStatus === 'in_progress'
        ? 'under_review'
        : rawStatus === 'replied'
        ? 'quoted'
        : rawStatus === 'archived'
        ? 'archived'
        : 'pending';

    return {
      id: String(row.id),
      request_code: codeMatch?.[1] || `NTX-INQ-${String(row.id).slice(0, 6).toUpperCase()}`,
      project_id: null,
      project_slug: projMatch?.[2] || 'custom-project',
      project_name:
        projMatch?.[1] || subj.replace(/^Project Customization:\s*/i, '').split('(')[0].trim() || 'Project Customization',
      client_user_id: extract('Client User ID') || '',
      client_name: String(row.name || 'Client'),
      client_email: String(row.email || ''),
      client_phone: row.phone ? String(row.phone) : null,
      company_name: extract('Company') || null,
      project_type: extract('Project Type') || 'Custom Project',
      desired_features: extract('Desired Features')
        ? extract('Desired Features').split(',').map((s) => s.trim()).filter(Boolean)
        : [],
      preferred_technologies: extract('Preferred Technologies')
        ? extract('Preferred Technologies').split(',').map((s) => s.trim()).filter(Boolean)
        : [],
      design_preferences: extract('Design Preferences') || null,
      additional_functionality: extract('Additional Functionality') || null,
      required_modifications: extract('Required Modifications') || null,
      reference_url: extract('Reference URL') || null,
      reference_file_path: null,
      reference_file_name: extract('Private Reference File') || null,
      budget_range: extract('Budget Range') || 'Flexible',
      expected_timeline: extract('Expected Timeline') || 'Standard',
      requirements_notes: extract('Requirements') || msg,
      additional_message: extract('Additional Message') || null,
      status: mappedStatus,
      quotation_amount: null,
      quotation_currency: 'USD',
      quotation_notes: null,
      admin_response: null,
      admin_internal_notes: row.admin_notes ? String(row.admin_notes) : null,
      converted_order_id: null,
      converted_order_code: null,
      created_at: String(row.created_at || new Date().toISOString()),
      updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
    };
  });

  return { requests: parsed, source: 'contact_enquiries_fallback' };
}

export async function updateCustomizationRequestAdmin(
  id: string,
  patch: {
    status?: CustomizationRequestStatus;
    quotation_amount?: string | null;
    quotation_notes?: string | null;
    admin_response?: string | null;
    admin_internal_notes?: string | null;
    converted_order_id?: string | null;
    converted_order_code?: string | null;
  },
  source: 'dedicated_table' | 'contact_enquiries_fallback'
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  if (source === 'dedicated_table') {
    const res = await supabase
      .from('project_customization_requests')
      .update({
        ...patch,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id')
      .maybeSingle();

    const verified = verifyMutationAffectedRow('update', 'project_customization_requests', res);
    if (!verified.ok) return { success: false, error: verified.error };
    await logStudioActivity('update_customization_request', 'project_customization_requests', id, patch);
    return { success: true };
  }

  // Fallback update on contact_enquiries
  const mappedEnquiryStatus =
    patch.status === 'converted_to_order'
      ? 'completed'
      : patch.status === 'quoted'
      ? 'replied'
      : patch.status === 'under_review' || patch.status === 'approved'
      ? 'in_progress'
      : patch.status === 'archived' || patch.status === 'rejected'
      ? 'archived'
      : 'new';

  const combinedNotes = [
    patch.admin_internal_notes ? `Internal Notes: ${patch.admin_internal_notes}` : null,
    patch.quotation_amount ? `Quotation: ${patch.quotation_amount}` : null,
    patch.quotation_notes ? `Quotation Details: ${patch.quotation_notes}` : null,
    patch.admin_response ? `Client Response: ${patch.admin_response}` : null,
    patch.converted_order_code ? `Converted Order: ${patch.converted_order_code}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await supabase
    .from('contact_enquiries')
    .update({
      enquiry_status: mappedEnquiryStatus,
      admin_notes: combinedNotes || null,
    })
    .eq('id', id)
    .select('id')
    .maybeSingle();

  const verified = verifyMutationAffectedRow('update', 'contact_enquiries', res);
  if (!verified.ok) return { success: false, error: verified.error };
  return { success: true };
}

export async function convertCustomizationRequestToOrder(
  req: ProjectCustomizationRequest,
  source: 'dedicated_table' | 'contact_enquiries_fallback'
): Promise<{ success: boolean; order?: ServiceOrder; error?: string }> {
  const detailsText = [
    `Converted from Project Customization Request ${req.request_code}`,
    `Base Project: ${req.project_name}`,
    `Project Type: ${req.project_type}`,
    req.desired_features.length > 0 ? `Desired Features: ${req.desired_features.join(', ')}` : null,
    req.preferred_technologies.length > 0
      ? `Preferred Technologies: ${req.preferred_technologies.join(', ')}`
      : null,
    req.design_preferences ? `Design Preferences: ${req.design_preferences}` : null,
    req.required_modifications ? `Required Modifications: ${req.required_modifications}` : null,
    req.additional_functionality ? `Additional Functionality: ${req.additional_functionality}` : null,
    `Requirements: ${req.requirements_notes}`,
    req.quotation_amount ? `Approved Quotation: ${req.quotation_amount}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const orderRes = await submitServiceOrder({
    client_user_id: req.client_user_id || null,
    client_name: req.client_name,
    client_email: req.client_email,
    client_phone: req.client_phone || undefined,
    client_company: req.company_name || undefined,
    service_name: req.project_type || 'Custom Project Development',
    similar_project_name: req.project_name,
    similar_project_slug: req.project_slug,
    project_title: `${req.project_name} — Custom Build (${req.request_code})`,
    project_details: detailsText,
    budget_range: req.quotation_amount || req.budget_range,
    deadline_label: req.expected_timeline,
    request_quotation: true,
    reference_files: req.reference_file_path
      ? [
          {
            name: req.reference_file_name || 'Reference Attachment',
            path: req.reference_file_path,
          },
        ]
      : [],
  });

  if (!orderRes.success || !orderRes.order) {
    return {
      success: false,
      error: orderRes.error || 'Could not convert customization request into an order.',
    };
  }

  await updateCustomizationRequestAdmin(
    req.id,
    {
      status: 'converted_to_order',
      converted_order_id: orderRes.order.id,
      converted_order_code: orderRes.order.order_code,
    },
    source
  );

  return { success: true, order: orderRes.order };
}

/* ============================================================================
   4. ADMIN PROJECT & CATEGORY CRUD + MEDIA UPLOAD/DELETE
   ============================================================================ */

export async function saveAdminProject(
  payload: Partial<Project>,
  existingId?: string | null
): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
  const cleanName = (payload.name || '').trim();
  if (!cleanName) {
    return { success: false, error: 'Project title is required.' };
  }
  const slug = (payload.slug || '').trim() || slugifyProjectIdentifier(cleanName);

  const normalizedPayload: Record<string, unknown> = {
    ...payload,
    name: cleanName,
    slug,
    is_published: payload.publish_status === 'draft' ? false : payload.is_published !== false,
    publish_status:
      payload.publish_status === 'draft' || payload.is_published === false
        ? 'draft'
        : 'published',
    is_hidden: Boolean(payload.is_hidden),
    updated_at: new Date().toISOString(),
  };

  const res = await executeAdaptiveUpsert(
    'projects',
    normalizedPayload,
    existingId || undefined
  );
  if (!res.success) {
    return { success: false, error: res.error || 'Failed to save project.' };
  }
  invalidateQueryCache('public_bundle');
  invalidateQueryCache('admin:projects');
  await logStudioActivity(existingId ? 'update_project' : 'create_project', 'projects', existingId || String(res.data?.id || ''), {
    name: cleanName,
    slug,
  });
  broadcastCmsUpdate('projects', existingId ? 'update' : 'create');
  return { success: true, data: res.data };
}

export async function duplicateAdminProject(
  source: Project,
  nextOrder: number
): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
  const copySuffix = Date.now().toString(36).slice(-4);
  const copyPayload: Partial<Project> = {
    ...source,
    name: `${source.name} (Copy)`,
    slug: `${slugifyProjectIdentifier(source.slug || source.name)}-copy-${copySuffix}`,
    is_published: false,
    publish_status: 'draft',
    display_order: nextOrder,
  };
  delete copyPayload.id;
  delete copyPayload.created_at;
  delete copyPayload.updated_at;

  return saveAdminProject(copyPayload, null);
}

export async function deleteAdminProject(
  projectId: string
): Promise<{ success: boolean; error?: string }> {
  const res = await executeAdaptiveDelete('projects', projectId);
  if (!res.success) {
    return { success: false, error: res.error || 'Failed to delete project.' };
  }
  invalidateQueryCache('public_bundle');
  invalidateQueryCache('admin:projects');
  await logStudioActivity('delete_project', 'projects', projectId, {});
  broadcastCmsUpdate('projects', 'delete');
  return { success: true };
}

export async function saveAdminProjectCategory(
  payload: Partial<ProjectCategory>,
  existingId?: string | null
): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
  const cleanName = (payload.name || '').trim();
  if (!cleanName) {
    return { success: false, error: 'Category name is required.' };
  }
  const slug = (payload.slug || '').trim() || slugifyProjectIdentifier(cleanName);
  const res = await executeAdaptiveUpsert(
    'project_categories',
    {
      ...payload,
      name: cleanName,
      slug,
      technologies: Array.isArray(payload.technologies) ? payload.technologies : [],
      display_order: Number(payload.display_order) || 1,
      is_published: payload.is_published !== false,
    },
    existingId || undefined
  );
  if (!res.success) {
    return { success: false, error: res.error || 'Failed to save project category.' };
  }
  invalidateQueryCache('public_bundle');
  broadcastCmsUpdate('project_categories', existingId ? 'update' : 'create');
  return { success: true, data: res.data };
}

export async function deleteAdminProjectCategory(
  categoryId: string
): Promise<{ success: boolean; error?: string }> {
  const res = await executeAdaptiveDelete('project_categories', categoryId);
  if (!res.success) {
    return { success: false, error: res.error || 'Failed to delete project category.' };
  }
  invalidateQueryCache('public_bundle');
  broadcastCmsUpdate('project_categories', 'delete');
  return { success: true };
}

export async function uploadProjectMediaAsset(
  file: File,
  kind: 'thumbnail' | 'screenshot' | 'design' | 'video' | 'poster' | 'deliverable'
): Promise<{
  success: boolean;
  publicUrl?: string;
  storagePath?: string;
  fileSizeLabel?: string;
  error?: string;
}> {
  const maxSizeMb = kind === 'video' ? 100 : kind === 'deliverable' ? 50 : 15;
  const folder =
    kind === 'video'
      ? 'projects/videos'
      : kind === 'deliverable'
      ? 'projects/deliverables'
      : kind === 'design'
      ? 'projects/designs'
      : 'projects/images';

  const res = await uploadMediaWithFallback(file, {
    preferredBucket: WEBSITE_MEDIA_BUCKET,
    folder,
    isPrivate: false,
    maxSizeMb,
  });

  if (!res.success || !res.publicUrl) {
    return { success: false, error: res.error || 'File upload failed.' };
  }

  const sizeKb = file.size / 1024;
  const fileSizeLabel =
    sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`;

  return {
    success: true,
    publicUrl: res.publicUrl,
    storagePath: res.storagePath,
    fileSizeLabel,
  };
}

export async function removeProjectStorageAsset(publicUrl: string): Promise<void> {
  if (!publicUrl || !publicUrl.includes('/storage/v1/object/')) return;
  try {
    await deleteMediaFromStorage(publicUrl);
  } catch {
    // Non-fatal cleanup
  }
}
