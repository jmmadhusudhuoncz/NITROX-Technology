import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveTechnologyIconMeta,
  TECHNOLOGY_ICON_CATALOG,
  LEARNING_STATUS_OPTIONS,
} from './technologyRegistry';

test('resolveTechnologyIconMeta maps core programming languages to official brand icons', () => {
  const cases: Array<{ input: string; expectedKey: string; expectedIconKey: string; expectedColor: string }> = [
    { input: 'HTML5', expectedKey: 'html5', expectedIconKey: 'SiHtml5', expectedColor: '#E34F26' },
    { input: 'CSS3', expectedKey: 'css3', expectedIconKey: 'SiCss', expectedColor: '#1572B6' },
    { input: 'JavaScript', expectedKey: 'javascript', expectedIconKey: 'SiJavascript', expectedColor: '#F7DF1E' },
    { input: 'TypeScript', expectedKey: 'typescript', expectedIconKey: 'SiTypescript', expectedColor: '#3178C6' },
    { input: 'Python', expectedKey: 'python', expectedIconKey: 'SiPython', expectedColor: '#3776AB' },
    { input: 'C++', expectedKey: 'cpp', expectedIconKey: 'SiCplusplus', expectedColor: '#00599C' },
    { input: 'C', expectedKey: 'c', expectedIconKey: 'SiC', expectedColor: '#A8B9CC' },
    { input: 'SQL', expectedKey: 'sql', expectedIconKey: 'Database', expectedColor: '#38BDF8' },
    { input: 'C#', expectedKey: 'csharp', expectedIconKey: 'SiSharp', expectedColor: '#512BD4' },
    { input: 'Java', expectedKey: 'java', expectedIconKey: 'FaJava', expectedColor: '#ED8B00' },
  ];

  for (const item of cases) {
    const meta = resolveTechnologyIconMeta(item.input);
    assert.equal(meta.key, item.expectedKey, `Failed key match for ${item.input}`);
    assert.equal(meta.iconKey, item.expectedIconKey, `Failed iconKey match for ${item.input}`);
    assert.equal(meta.brandColor, item.expectedColor, `Failed color match for ${item.input}`);
  }
});

test('resolveTechnologyIconMeta resolves all 41 requested agency ecosystem software tools', () => {
  const requestedAgencyTools = [
    'VS Code',
    'Acode',
    'Android Studio',
    'React',
    'Node.js',
    'Supabase',
    'Firebase',
    'PostgreSQL',
    'Figma',
    'Photoshop',
    'Illustrator',
    'CorelDRAW',
    'Canva',
    'Blender',
    'Unity',
    'Unreal Engine',
    'After Effects',
    'Premiere Pro',
    'CapCut',
    'DaVinci Resolve',
    'Python',
    'TensorFlow',
    'PyTorch',
    'OpenCV',
    'Arduino IDE',
    'PlatformIO',
    'KiCad',
    'ROS',
    'Google Search Console',
    'Google Analytics',
    'Ahrefs',
    'Semrush',
    'Trello',
    'Notion',
    'Jira',
    'GitHub',
    'Docker',
    'Vercel',
    'Netlify',
    'Slack',
    'Discord',
  ];

  for (const toolName of requestedAgencyTools) {
    const meta = resolveTechnologyIconMeta(toolName);
    assert.notEqual(
      meta.key,
      'generic',
      `Expected non-generic brand icon resolution for "${toolName}"`
    );
    assert.ok(meta.brandColor.startsWith('#'), `Expected valid hex brand color for "${toolName}"`);
  }
});

test('resolveTechnologyIconMeta distinguishes Java from JavaScript and Android from Android Studio', () => {
  const jsMeta = resolveTechnologyIconMeta('JavaScript');
  const javaMeta = resolveTechnologyIconMeta('Java');
  assert.equal(jsMeta.key, 'javascript');
  assert.equal(javaMeta.key, 'java');

  const androidMeta = resolveTechnologyIconMeta('Android');
  const androidStudioMeta = resolveTechnologyIconMeta('Android Studio');
  assert.equal(androidMeta.key, 'android');
  assert.equal(androidStudioMeta.key, 'android-studio');
});

test('resolveTechnologyIconMeta returns safe fallback for unknown technology names', () => {
  const fallback = resolveTechnologyIconMeta('UnknownQuantumFramework999');
  assert.equal(fallback.key, 'generic');
  assert.equal(fallback.iconKey, 'Code2');
});

test('TECHNOLOGY_ICON_CATALOG has unique keys and includes honest status options', () => {
  const keys = new Set<string>();
  for (const entry of TECHNOLOGY_ICON_CATALOG) {
    assert.equal(keys.has(entry.key), false, `Duplicate catalog key: ${entry.key}`);
    keys.add(entry.key);
  }

  assert.ok(LEARNING_STATUS_OPTIONS.includes('Actively Used'));
  assert.ok(LEARNING_STATUS_OPTIONS.includes('Familiar'));
  assert.ok(LEARNING_STATUS_OPTIONS.includes('Planned'));
  assert.ok(LEARNING_STATUS_OPTIONS.includes('Experienced'));
});
