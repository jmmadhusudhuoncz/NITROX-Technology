import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBasePath,
  stripBasePath,
  withBasePath,
} from './basePath';

describe('basePath GitHub Pages subpath utilities', () => {
  it('normalizes root, empty, relative, and repo subpath values consistently', () => {
    assert.equal(normalizeBasePath(undefined), '/');
    assert.equal(normalizeBasePath(''), '/');
    assert.equal(normalizeBasePath('/'), '/');
    assert.equal(normalizeBasePath('./'), '/');
    assert.equal(normalizeBasePath('nitrox-web'), '/nitrox-web/');
    assert.equal(normalizeBasePath('/nitrox-web'), '/nitrox-web/');
    assert.equal(normalizeBasePath('/nitrox-web/'), '/nitrox-web/');
  });

  it('strips repo subpath from window.location.pathname cleanly without touching root routes', () => {
    assert.equal(stripBasePath('/services', '/'), '/services');
    assert.equal(stripBasePath('/nitrox-web', '/nitrox-web/'), '/');
    assert.equal(stripBasePath('/nitrox-web/', '/nitrox-web/'), '/');
    assert.equal(stripBasePath('/nitrox-web/projects/cyber-nexus', '/nitrox-web/'), '/projects/cyber-nexus');
    assert.equal(stripBasePath('/admin', '/'), '/admin');
    assert.equal(stripBasePath('/nitrox-web/admin', '/nitrox-web/'), '/admin');
  });

  it('prefixes app routes and local /assets/ URLs without double-prefixing or mutating external URLs', () => {
    assert.equal(withBasePath('/services', '/'), '/services');
    assert.equal(withBasePath('/', '/nitrox-web/'), '/nitrox-web/');
    assert.equal(withBasePath('/services?lang=bn', '/nitrox-web/'), '/nitrox-web/services?lang=bn');
    assert.equal(withBasePath('/assets/nitrox-logo-official.png', '/nitrox-web/'), '/nitrox-web/assets/nitrox-logo-official.png');
    // Already prefixed stays idempotent
    assert.equal(withBasePath('/nitrox-web/assets/logo.png', '/nitrox-web/'), '/nitrox-web/assets/logo.png');
    // External & special schemes untouched
    assert.equal(withBasePath('https://nitrox.technology/assets/x.png', '/nitrox-web/'), 'https://nitrox.technology/assets/x.png');
    assert.equal(withBasePath('data:image/png;base64,abc', '/nitrox-web/'), 'data:image/png;base64,abc');
    assert.equal(withBasePath('blob:https://example.com/123', '/nitrox-web/'), 'blob:https://example.com/123');
    assert.equal(withBasePath('#section-services', '/nitrox-web/'), '#section-services');
  });
});
