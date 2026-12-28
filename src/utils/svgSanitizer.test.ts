import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAndSanitizeSvg,
  sanitizeSafeUrl,
  sanitizeImageSrc,
} from './svgSanitizer';

test('validateAndSanitizeSvg accepts clean SVG and produces data URI', () => {
  const res = validateAndSanitizeSvg(
    '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z" fill="#76B900"/></svg>'
  );
  assert.equal(res.valid, true);
  assert.ok(res.sanitizedSvg?.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(res.dataUri?.startsWith('data:image/svg+xml;charset=utf-8,'));
});

test('validateAndSanitizeSvg strips script tags, event handlers, and javascript hrefs', () => {
  const malicious =
    '<svg viewBox="0 0 24 24" onload="alert(1)"><script>alert("xss")</script><a href="javascript:alert(2)"><rect width="10" height="10" onclick="evil()"/></a><foreignObject><div>bad</div></foreignObject></svg>';
  const res = validateAndSanitizeSvg(malicious);
  assert.equal(res.valid, true);
  assert.ok(res.sanitizedSvg);
  assert.equal(/<script/i.test(res.sanitizedSvg), false);
  assert.equal(/onload=/i.test(res.sanitizedSvg), false);
  assert.equal(/onclick=/i.test(res.sanitizedSvg), false);
  assert.equal(/javascript:/i.test(res.sanitizedSvg), false);
  assert.equal(/foreignObject/i.test(res.sanitizedSvg), false);
});

test('validateAndSanitizeSvg rejects non-SVG text', () => {
  const res = validateAndSanitizeSvg('<div>Not an SVG</div>');
  assert.equal(res.valid, false);
  assert.equal(res.sanitizedSvg, null);
});

test('sanitizeSafeUrl allows https, mailto, tel, relative paths and blocks javascript:', () => {
  assert.equal(sanitizeSafeUrl('https://wa.me/8801866075871'), 'https://wa.me/8801866075871');
  assert.equal(
    sanitizeSafeUrl('mailto:jmmadhusudhuoncz@gmail.com'),
    'mailto:jmmadhusudhuoncz@gmail.com'
  );
  assert.equal(sanitizeSafeUrl('/projects'), '/projects');
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), '#');
});

test('sanitizeImageSrc permits https, relative paths, and image data URIs only', () => {
  assert.equal(sanitizeImageSrc('/assets/nitrox-logo-official.png'), '/assets/nitrox-logo-official.png');
  assert.equal(sanitizeImageSrc('https://example.com/icon.png'), 'https://example.com/icon.png');
  assert.equal(sanitizeImageSrc('javascript:alert(1)'), null);
  assert.equal(sanitizeImageSrc('data:text/html,hi'), null);
});
