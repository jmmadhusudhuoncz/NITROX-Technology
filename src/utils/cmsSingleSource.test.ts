import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTeamMemberRow,
  resolvePublicTeamDisplay,
} from './agencyUpgrade';
import {
  findMemberProfileResolution,
  packMemberExtendedProfileForStorage,
  resolveMemberSocialLinksForDisplay,
  unpackMemberExtendedProfile,
} from './memberProfile';
import { buildAdaptivePayloads } from './schemaAdapter';
import type { TeamMember } from '../types/database';

test('resolvePublicTeamDisplay never resurrects baseline members when allowBaselineFallback is false', () => {
  const emptyRes = resolvePublicTeamDisplay([], { allowBaselineFallback: false });
  assert.deepEqual(emptyRes.publishedMembers, []);
  assert.equal(emptyRes.showPendingSecondSlot, false);

  const singleMember: TeamMember = {
    id: '00000000-0000-0000-0000-000000000101',
    full_name: 'Aria Chowdhury',
    specialist_slug: 'aria',
    role_title: 'Lead Systems Architect',
    department: 'Programming & SEO',
    bio: 'Builds resilient cloud backends.',
    avatar_url: null,
    skills: ['TypeScript', 'PostgreSQL'],
    linkedin_url: null,
    github_url: null,
    display_order: 1,
    is_published: true,
    created_at: '2026-05-01T00:00:00Z',
  };

  const singleRes = resolvePublicTeamDisplay([singleMember], {
    allowBaselineFallback: false,
  });
  assert.equal(singleRes.publishedMembers.length, 1);
  assert.equal(singleRes.publishedMembers[0].full_name, 'Aria Chowdhury');

  const draftExcluded = resolvePublicTeamDisplay(
    [{ ...singleMember, is_published: false }],
    { allowBaselineFallback: false }
  );
  assert.deepEqual(draftExcluded.publishedMembers, []);
});

test('Team member portfolio_url and opt-in public contact info round-trip safely while private authorized_email stays hidden', () => {
  const packed = packMemberExtendedProfileForStorage({
    specialist_slug: 'aria',
    short_intro: 'Cloud architecture & distributed SQL',
    show_public_email: true,
    portfolio_url: 'https://aria.example.dev',
    public_contact_email: 'hello@aria.example.dev',
    public_phone: '+8801700000001',
    public_whatsapp: 'https://wa.me/8801700000001',
  });

  const dbRow: Record<string, unknown> = {
    id: '00000000-0000-0000-0000-000000000102',
    name: 'Aria Chowdhury',
    position: 'Principal Architect',
    department: 'Programming & SEO',
    authorized_email: 'private-admin-secret@gmail.com',
    social_links: {
      github: 'https://github.com/aria',
      _profile: packed,
    },
    is_published: true,
    display_order: 1,
  };

  const unpacked = unpackMemberExtendedProfile(dbRow);
  assert.equal(unpacked.portfolio_url, 'https://aria.example.dev');
  assert.equal(unpacked.public_contact_email, 'hello@aria.example.dev');
  assert.equal(unpacked.public_phone, '+8801700000001');
  assert.equal(unpacked.public_whatsapp, 'https://wa.me/8801700000001');

  const normalized = normalizeTeamMemberRow(dbRow);
  assert.equal(normalized.portfolio_url, 'https://aria.example.dev');
  assert.equal(normalized.public_contact_email, 'hello@aria.example.dev');
  assert.equal(normalized.public_phone, '+8801700000001');
  assert.equal(normalized.public_whatsapp, 'https://wa.me/8801700000001');

  const displayedLinks = resolveMemberSocialLinksForDisplay(normalized);
  const renderedUrls = displayedLinks.map((l) => l.url);
  assert.ok(renderedUrls.includes('https://aria.example.dev'));
  assert.ok(renderedUrls.includes('mailto:hello@aria.example.dev'));
  assert.ok(!renderedUrls.some((u) => u.includes('private-admin-secret@gmail.com')));

  // Toggling show_public_email off suppresses mailto even if public_contact_email was entered
  const hiddenEmailLinks = resolveMemberSocialLinksForDisplay({
    ...normalized,
    show_public_email: false,
  });
  assert.ok(!hiddenEmailLinks.some((l) => l.platform === 'email'));
});

test('findMemberProfileResolution blocks unpublished profiles unless includeUnpublished is enabled', () => {
  const draftMember: TeamMember = {
    id: '00000000-0000-0000-0000-000000000103',
    full_name: 'Tariq Hasan',
    specialist_slug: 'tariq',
    role_title: 'Security Engineer',
    department: 'Project Management & Cybersecurity',
    bio: null,
    avatar_url: null,
    skills: [],
    linkedin_url: null,
    github_url: null,
    display_order: 2,
    is_published: false,
    created_at: '2026-05-01T00:00:00Z',
  };

  const publicLookup = findMemberProfileResolution([draftMember], 'tariq', {
    includeUnpublished: false,
  });
  assert.equal(publicLookup.status, 'unpublished');
  assert.equal(publicLookup.member, null);

  const previewLookup = findMemberProfileResolution([draftMember], 'tariq', {
    includeUnpublished: true,
  });
  assert.equal(previewLookup.status, 'found');
  assert.equal(previewLookup.member?.full_name, 'Tariq Hasan');
});

test('buildAdaptivePayloads for team_members preserves portfolio and contact fields without leaking private fields into portfolio', () => {
  const adapted = buildAdaptivePayloads('team_members', {
    full_name: 'Nadia Karim',
    role_title: 'Product Designer',
    department: 'Creative & Design',
    portfolio_url: 'https://nadia.design',
    public_contact_email: 'nadia@nitroxtechnology.com',
    public_phone: '+8801800000002',
    public_whatsapp: '+8801800000002',
    show_public_email: true,
    is_published: true,
  });

  assert.equal(adapted.extendedPayload.portfolio_url, 'https://nadia.design');
  assert.equal(adapted.extendedPayload.public_contact_email, 'nadia@nitroxtechnology.com');
  assert.equal(adapted.extendedPayload.public_phone, '+8801800000002');
  assert.equal(adapted.extendedPayload.public_whatsapp, '+8801800000002');
  const sl = adapted.liveCorePayload.social_links as Record<string, unknown>;
  assert.equal(sl.portfolio, 'https://nadia.design');
  assert.equal(sl.phone, '+8801800000002');
});
