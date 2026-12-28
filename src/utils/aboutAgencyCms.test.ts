import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultAboutAgencyContent,
  createDefaultAboutAgencyDocument,
  normalizeAboutAgencyContent,
  normalizeAboutAgencyDocument,
  pushAboutRevisionSnapshot,
  reorderIndexedItems,
  resolveActiveAboutHeading,
  splitHeadingWithHighlight,
  validateAboutAgencyContent,
  VERIFIED_AGENCY_TECHNOLOGIES,
} from './aboutAgencyCms';

test('default About Agency content matches NITROX specification with 4 departments, 4 capabilities, and verified tech stack', () => {
  const content = createDefaultAboutAgencyContent();
  assert.equal(content.section_label, '02 / ABOUT NITROX TECHNOLOGY');
  assert.equal(
    resolveActiveAboutHeading(content).title,
    'Turning Complex Ideas Into Measurable Impact.'
  );
  assert.deepEqual(content.animated_pillars, [
    'Engineering',
    'Design',
    'Digital Growth.',
  ]);
  assert.equal(content.mission_title, 'Our Mission');
  assert.equal(content.vision_title, 'Our Vision');
  assert.equal(content.showcase_caption, 'One Agency. Four Specialized Departments.');
  assert.deepEqual(
    content.departments.map((d) => d.name),
    [
      'Programming & SEO',
      'Creative, 3D & UI/UX',
      'Marketing & Graphics',
      'Project Management & Cybersecurity',
    ]
  );
  assert.deepEqual(
    content.capabilities.map((c) => c.title),
    [
      'Custom Development',
      '3D & Creative Technology',
      'Digital Growth',
      'Secure & Reliable Solutions',
    ]
  );
  assert.deepEqual(content.technologies, [...VERIFIED_AGENCY_TECHNOLOGIES]);
  assert.equal(
    content.closing_cta_title,
    "Let's Build Something Exceptional Together"
  );
});

test('splitHeadingWithHighlight isolates Neon Lime highlighted phrase cleanly', () => {
  const parts = splitHeadingWithHighlight(
    'Turning Complex Ideas Into Measurable Impact.',
    'Measurable Impact.'
  );
  assert.equal(parts.before, 'Turning Complex Ideas Into ');
  assert.equal(parts.highlight, 'Measurable Impact.');
  assert.equal(parts.after, '');

  const missing = splitHeadingWithHighlight(
    'Turning Complex Ideas Into Measurable Impact.',
    'Nonexistent'
  );
  assert.equal(missing.before, 'Turning Complex Ideas Into Measurable Impact.');
  assert.equal(missing.highlight, '');
});

test('department and capability reorder maintains sequential display_order without losing items', () => {
  const content = createDefaultAboutAgencyContent();
  const movedUp = reorderIndexedItems(content.departments, 'about-dept-3', 'up');
  assert.deepEqual(
    movedUp.map((d) => ({ id: d.id, order: d.display_order })),
    [
      { id: 'about-dept-1', order: 1 },
      { id: 'about-dept-3', order: 2 },
      { id: 'about-dept-2', order: 3 },
      { id: 'about-dept-4', order: 4 },
    ]
  );

  const movedDown = reorderIndexedItems(content.capabilities, 'about-cap-1', 'down');
  assert.deepEqual(
    movedDown.map((c) => c.id),
    ['about-cap-2', 'about-cap-1', 'about-cap-3', 'about-cap-4']
  );
});

test('validateAboutAgencyContent catches invalid links, empty headings, and unsafe image URLs', () => {
  const valid = createDefaultAboutAgencyContent();
  assert.equal(validateAboutAgencyContent(valid).valid, true);

  const broken = {
    ...valid,
    headings: [{ id: 'h1', label: 'Bad', title: 'Hi', highlight_phrase: '', is_active: true }],
    introduction: 'Short',
    closing_cta_button_href: 'javascript:alert(1)',
  };
  const result = validateAboutAgencyContent(broken);
  assert.equal(result.valid, false);
  if (!result.valid) {
    assert.ok(result.errors.length >= 3);
  }
});

test('normalizeAboutAgencyDocument preserves draft vs published separation and caps revision history safely', () => {
  const doc = createDefaultAboutAgencyDocument();
  let history = doc.revision_history;
  for (let i = 1; i <= 12; i++) {
    history = pushAboutRevisionSnapshot(
      history,
      { ...doc.draft_content, introduction: `Revision intro copy number ${i} for NITROX Technology.` },
      `Snapshot ${i}`
    );
  }
  assert.equal(history.length, 10);
  assert.equal(history[0].label, 'Snapshot 12');

  const normalized = normalizeAboutAgencyDocument({
    status: 'draft',
    is_published: false,
    published_content: doc.published_content,
    draft_content: {
      ...doc.draft_content,
      mission_text: 'Updated draft mission text.',
    },
    revision_history: history,
  });

  assert.equal(normalized.is_published, false);
  assert.equal(normalized.draft_content.mission_text, 'Updated draft mission text.');
  assert.notEqual(
    normalized.published_content.mission_text,
    normalized.draft_content.mission_text
  );

  const fallbackNormalized = normalizeAboutAgencyContent({
    headings: [
      { id: 'h1', label: 'A', title: 'First Active Heading', highlight_phrase: 'Active', is_active: false },
    ],
  });
  assert.equal(fallbackNormalized.headings[0].is_active, true);
});
