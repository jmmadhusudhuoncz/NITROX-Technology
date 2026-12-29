import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Certificate,
  TeamMember,
  TeamMemberCredentialEntry,
} from '../types/database';
import {
  countAgencyWideCertificates,
  countCertificatesForMember,
  filterCertificatesByMember,
  inferCertificateFileType,
  isCertificateAssignedToMember,
  resolveCertificateHolderMember,
  resolveMemberPortfolioCertificates,
} from './memberCertificates';

const MEMBERS: TeamMember[] = [
  {
    id: 'mem-madhu',
    full_name: 'Madhu',
    role_title: 'Co-Founder & Lead Developer',
    department: 'Programming & SEO',
    bio: null,
    avatar_url: null,
    skills: ['TypeScript', 'React'],
    linkedin_url: null,
    github_url: null,
    specialist_slug: 'madhu',
    is_published: true,
    display_order: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'mem-jibon',
    full_name: 'Jibon',
    role_title: 'Founder & 3D Game Lead',
    department: '3D Game Studio',
    bio: null,
    avatar_url: null,
    skills: ['Unreal Engine 5', 'Blender'],
    linkedin_url: null,
    github_url: null,
    specialist_slug: 'jibon',
    is_published: true,
    display_order: 2,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

const CERTIFICATES: Certificate[] = [
  {
    id: 'cert-1',
    title: 'Full-Stack Security Audit',
    issuing_organization: 'OWASP Foundation',
    issue_date: '2025-04-01',
    credential_id: 'OWASP-1001',
    verification_url: null,
    file_url: 'https://cdn.example.com/certs/owasp.pdf',
    file_type: 'pdf',
    description: null,
    category: 'Security',
    is_published: true,
    display_order: 1,
    team_member_id: 'mem-madhu',
    team_member_name: 'Madhu',
    team_member_slug: 'madhu',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cert-2',
    title: 'Unreal Engine 5 Cinematics',
    issuing_organization: 'Epic Games',
    issue_date: '2025-06-15',
    credential_id: null,
    verification_url: null,
    file_url: 'https://cdn.example.com/certs/ue5.png',
    file_type: 'image',
    description: null,
    category: '3D & Games',
    is_published: true,
    display_order: 2,
    team_member_slug: 'jibon',
    team_member_name: 'Jibon',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cert-3',
    title: 'NITROX ISO Compliance',
    issuing_organization: 'ISO Board',
    issue_date: '2025-08-01',
    credential_id: null,
    verification_url: null,
    file_url: 'https://cdn.example.com/certs/iso.webp',
    file_type: 'image',
    description: null,
    category: 'Agency Compliance',
    is_published: true,
    display_order: 3,
    team_member_id: null,
    team_member_name: null,
    team_member_slug: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

test('inferCertificateFileType detects pdf, image, and verification links accurately', () => {
  assert.equal(inferCertificateFileType('https://cdn.example.com/doc.pdf?v=1'), 'pdf');
  assert.equal(inferCertificateFileType('data:application/pdf;base64,AAAA'), 'pdf');
  assert.equal(inferCertificateFileType('https://cdn.example.com/badge.png', undefined, 'image'), 'image');
  assert.equal(inferCertificateFileType('', 'https://verify.example.com/123', 'image'), 'link');
  assert.equal(inferCertificateFileType(null, 'https://verify.example.com/123'), 'link');
});

test('member assignment matching and counting work across id, slug, and agency-wide filters', () => {
  assert.equal(isCertificateAssignedToMember(CERTIFICATES[0], MEMBERS[0]), true);
  assert.equal(isCertificateAssignedToMember(CERTIFICATES[0], MEMBERS[1]), false);
  assert.equal(isCertificateAssignedToMember(CERTIFICATES[1], MEMBERS[1]), true);
  assert.equal(isCertificateAssignedToMember(CERTIFICATES[2], MEMBERS[0]), false);

  assert.equal(countCertificatesForMember(CERTIFICATES, MEMBERS[0]), 1);
  assert.equal(countCertificatesForMember(CERTIFICATES, MEMBERS[1]), 1);
  assert.equal(countAgencyWideCertificates(CERTIFICATES), 1);

  assert.equal(resolveCertificateHolderMember(CERTIFICATES[1], MEMBERS)?.id, 'mem-jibon');
  assert.equal(resolveCertificateHolderMember(CERTIFICATES[2], MEMBERS), null);

  assert.equal(filterCertificatesByMember(CERTIFICATES, MEMBERS, 'all').length, 3);
  assert.equal(filterCertificatesByMember(CERTIFICATES, MEMBERS, 'agency').length, 1);
  assert.equal(filterCertificatesByMember(CERTIFICATES, MEMBERS, 'mem-madhu')[0]?.id, 'cert-1');
  assert.equal(filterCertificatesByMember(CERTIFICATES, MEMBERS, 'jibon')[0]?.id, 'cert-2');
});

test('resolveMemberPortfolioCertificates merges vault certs and profile entries without duplicates and sanitizes unsafe URLs', () => {
  const profileEntries: TeamMemberCredentialEntry[] = [
    {
      id: 'cred-dup',
      team_member_id: 'mem-madhu',
      entry_type: 'certification',
      title: 'Full-Stack Security Audit',
      institution: 'OWASP Foundation',
      period_label: '2025',
      credential_url: 'https://cdn.example.com/certs/owasp.pdf',
      is_visible: true,
      display_order: 1,
    },
    {
      id: 'cred-unique-img',
      team_member_id: 'mem-madhu',
      entry_type: 'certification',
      title: 'TypeScript Architecture Spec',
      institution: 'NITROX Academy',
      period_label: '2026',
      credential_url: 'https://cdn.example.com/certs/ts-spec.png',
      is_visible: true,
      display_order: 2,
    },
    {
      id: 'cred-unsafe-url',
      team_member_id: 'mem-madhu',
      entry_type: 'certification',
      title: 'External Badge',
      institution: 'Example Issuer',
      period_label: '2026',
      credential_url: 'javascript:alert(1)',
      is_visible: true,
      display_order: 3,
    },
    {
      id: 'cred-hidden',
      team_member_id: 'mem-madhu',
      entry_type: 'certification',
      title: 'Hidden Draft Cert',
      institution: 'Draft Org',
      is_visible: false,
      display_order: 4,
    },
  ];

  const merged = resolveMemberPortfolioCertificates(
    MEMBERS[0],
    profileEntries,
    CERTIFICATES
  );

  // Should contain: cert-1 (vault, deduped against cred-dup), cred-unique-img (media image), cred-unsafe-url (sanitized null URL)
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'cert-1');
  assert.equal(merged[0].fileType, 'pdf');
  assert.equal(merged[1].id, 'cred-unique-img');
  assert.equal(merged[1].fileType, 'image');
  assert.equal(merged[1].fileUrl, 'https://cdn.example.com/certs/ts-spec.png');
  assert.equal(merged[2].id, 'cred-unsafe-url');
  assert.equal(merged[2].fileUrl, null);
  assert.equal(merged[2].verificationUrl, null);
});

test('Migration 039 SQL defines team_member_id link, index, and realtime publication safely', () => {
  const sqlPath = path.join(
    process.cwd(),
    'supabase/migrations/039_certificates_team_member_link.sql'
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.ok(sql.includes('team_member_id UUID REFERENCES public.team_members(id)'));
  assert.ok(sql.includes('team_member_name TEXT'));
  assert.ok(sql.includes('team_member_slug TEXT'));
  assert.ok(sql.includes('idx_certificates_member_published_order'));
  assert.ok(!/INSERT\s+INTO\s+public\.certificates/i.test(sql));
});
