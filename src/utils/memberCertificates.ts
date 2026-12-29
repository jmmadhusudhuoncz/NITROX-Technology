import type {
  Certificate,
  TeamMember,
  TeamMemberCredentialEntry,
} from '../types/database';
import { resolveMemberCanonicalSlug } from './memberProfile';
import { sanitizeSafeUrl } from './svgSanitizer';

export function inferCertificateFileType(
  fileUrl: string | null | undefined,
  verificationUrl?: string | null,
  explicitType?: unknown
): Certificate['file_type'] {
  const urlStr = (fileUrl || '').trim();
  const isPdf =
    urlStr.startsWith('data:application/pdf') ||
    /\.pdf(\?.*)?$/i.test(urlStr);
  if (isPdf) return 'pdf';
  if (
    explicitType === 'pdf' ||
    explicitType === 'link' ||
    explicitType === 'image'
  ) {
    if (explicitType === 'image' && !urlStr && verificationUrl) {
      return 'link';
    }
    return explicitType;
  }
  if (!urlStr && verificationUrl) return 'link';
  return 'image';
}

export function isCertificateAssignedToMember(
  cert: Pick<
    Certificate,
    'team_member_id' | 'team_member_slug' | 'team_member_name'
  >,
  member: Pick<TeamMember, 'id' | 'specialist_slug' | 'full_name'>
): boolean {
  const certMemberId = (cert.team_member_id || '').trim();
  const memberId = (member.id || '').trim();
  if (certMemberId && memberId && certMemberId === memberId) {
    return true;
  }

  const certSlug = (cert.team_member_slug || '').trim().toLowerCase();
  const memberSlug = resolveMemberCanonicalSlug(member).toLowerCase();
  if (certSlug && memberSlug && certSlug === memberSlug) {
    return true;
  }

  const certName = (cert.team_member_name || '').trim().toLowerCase();
  const memberName = (member.full_name || '').trim().toLowerCase();
  if (certName && memberName && certName === memberName) {
    return true;
  }

  return false;
}

export function countCertificatesForMember(
  certificates: Certificate[],
  member: Pick<TeamMember, 'id' | 'specialist_slug' | 'full_name'>
): number {
  return (certificates || []).filter((c) =>
    isCertificateAssignedToMember(c, member)
  ).length;
}

export function countAgencyWideCertificates(certificates: Certificate[]): number {
  return (certificates || []).filter(
    (c) => !c.team_member_id && !c.team_member_slug && !c.team_member_name
  ).length;
}

export function filterCertificatesByMember(
  certificates: Certificate[],
  members: TeamMember[],
  selectedMemberKey: string
): Certificate[] {
  const list = certificates || [];
  if (!selectedMemberKey || selectedMemberKey === 'all') {
    return list;
  }
  if (selectedMemberKey === 'agency') {
    return list.filter(
      (c) => !c.team_member_id && !c.team_member_slug && !c.team_member_name
    );
  }

  const matchedMember = (members || []).find(
    (m) =>
      m.id === selectedMemberKey ||
      resolveMemberCanonicalSlug(m).toLowerCase() ===
        selectedMemberKey.trim().toLowerCase()
  );

  if (matchedMember) {
    return list.filter((c) => isCertificateAssignedToMember(c, matchedMember));
  }

  const needle = selectedMemberKey.trim().toLowerCase();
  return list.filter(
    (c) =>
      (c.team_member_id || '').trim().toLowerCase() === needle ||
      (c.team_member_slug || '').trim().toLowerCase() === needle ||
      (c.team_member_name || '').trim().toLowerCase() === needle
  );
}

export function resolveCertificateHolderMember(
  cert: Pick<
    Certificate,
    'team_member_id' | 'team_member_slug' | 'team_member_name'
  >,
  members: TeamMember[]
): TeamMember | null {
  return (
    (members || []).find((m) => isCertificateAssignedToMember(cert, m)) || null
  );
}

export interface PortfolioCertificateDisplayItem {
  id: string;
  title: string;
  issuer: string;
  periodLabel: string | null;
  expirationDate?: string | null;
  credentialId?: string | null;
  description: string | null;
  fileUrl: string | null;
  fileType: 'image' | 'pdf' | 'link';
  verificationUrl: string | null;
  category?: string | null;
  sourceCertificate?: Certificate | null;
}

/**
 * Combines a member's explicit profile `certification` entries with published
 * records from `public.certificates` assigned to that team member, deduplicating
 * cleanly by title + URL/file.
 */
export function resolveMemberPortfolioCertificates(
  member: Pick<TeamMember, 'id' | 'specialist_slug' | 'full_name'>,
  memberCertificationEntries: TeamMemberCredentialEntry[],
  siteCertificates: Certificate[]
): PortfolioCertificateDisplayItem[] {
  const results: PortfolioCertificateDisplayItem[] = [];
  const seen = new Set<string>();

  const makeKey = (title: string, urlA?: string | null, urlB?: string | null) =>
    `${title.trim().toLowerCase()}|${(urlA || urlB || '').trim().toLowerCase()}`;

  // 1. Vault certificates assigned to this member (rich file_url, PDF/image preview, expiry, ID)
  const linkedVault = (siteCertificates || [])
    .filter(
      (c) =>
        c &&
        c.is_published !== false &&
        c.title.trim() !== '' &&
        isCertificateAssignedToMember(c, member)
    )
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

  for (const cert of linkedVault) {
    const fileUrl = cert.file_url?.trim() || null;
    const verificationUrl = cert.verification_url
      ? sanitizeSafeUrl(cert.verification_url, '') || null
      : null;
    const key = makeKey(cert.title, fileUrl, verificationUrl);
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      id: cert.id,
      title: cert.title.trim(),
      issuer: cert.issuing_organization.trim(),
      periodLabel: cert.issue_date || null,
      expirationDate: cert.expiration_date || null,
      credentialId: cert.credential_id || null,
      description: cert.description || null,
      fileUrl,
      fileType: inferCertificateFileType(fileUrl, verificationUrl, cert.file_type),
      verificationUrl,
      category: cert.category || null,
      sourceCertificate: cert,
    });
  }

  // 2. Member profile certification entries added directly on /team/:slug editor
  for (const entry of memberCertificationEntries || []) {
    if (!entry || entry.is_visible === false || !entry.title.trim()) continue;
    const safeUrl = entry.credential_url
      ? sanitizeSafeUrl(entry.credential_url, '') || null
      : null;
    const key = makeKey(entry.title, safeUrl, null);
    if (seen.has(key)) continue;
    seen.add(key);

    const inferredType = safeUrl
      ? inferCertificateFileType(safeUrl, safeUrl, undefined)
      : 'link';
    const isMediaFile =
      Boolean(safeUrl) &&
      (inferredType === 'pdf' ||
        /\.(png|jpe?g|webp|svg|avif)(\?.*)?$/i.test(safeUrl || '') ||
        (safeUrl || '').startsWith('data:image/'));

    results.push({
      id: entry.id,
      title: entry.title.trim(),
      issuer: entry.institution.trim(),
      periodLabel: entry.period_label || null,
      description: entry.description || null,
      fileUrl: isMediaFile ? safeUrl : null,
      fileType: isMediaFile ? inferredType : 'link',
      verificationUrl: !isMediaFile ? safeUrl : null,
      sourceCertificate: null,
    });
  }

  return results;
}
