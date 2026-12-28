import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveRouteActiveHref,
  pickBestVisibleSection,
  computeIndicatorGeometry,
  getHomeSectionIdForHref,
  type SectionVisibilitySample,
} from './navScrollSpy';

const NAV_HREFS = [
  '/',
  '/about',
  '/services',
  '/development',
  '/projects',
  '/skills',
  '/certificates',
  '/experience',
  '/contact',
];

test('resolveRouteActiveHref maps exact routes, nested routes, and aliases', () => {
  assert.equal(resolveRouteActiveHref('/', NAV_HREFS), '/');
  assert.equal(resolveRouteActiveHref('/about', NAV_HREFS), '/about');
  assert.equal(resolveRouteActiveHref('/services/full-stack-web-development', NAV_HREFS), '/services');
  assert.equal(resolveRouteActiveHref('/service', NAV_HREFS), '/services');
  assert.equal(resolveRouteActiveHref('/portfolio', NAV_HREFS), '/projects');
  assert.equal(resolveRouteActiveHref('/portfolio/formulax-pro', NAV_HREFS), '/projects');
  assert.equal(resolveRouteActiveHref('/projects/nitrox-os?tab=overview', NAV_HREFS), '/projects');
  assert.equal(resolveRouteActiveHref('/certificates', NAV_HREFS), '/certificates');
  assert.equal(resolveRouteActiveHref('/unknown-page', NAV_HREFS), '/');
});

test('pickBestVisibleSection keeps Home active near top of page', () => {
  const samples: SectionVisibilitySample[] = [
    { href: '/', isIntersecting: true, intersectionRatio: 0.7, top: 0, bottom: 720 },
    { href: '/services', isIntersecting: true, intersectionRatio: 0.4, top: 720, bottom: 1300 },
  ];

  assert.equal(pickBestVisibleSection(samples, 900, 24, false), '/');
});

test('pickBestVisibleSection selects the section spanning the focal reading line', () => {
  const samples: SectionVisibilitySample[] = [
    { href: '/', isIntersecting: true, intersectionRatio: 0.15, top: -600, bottom: 120 },
    { href: '/services', isIntersecting: true, intersectionRatio: 0.65, top: 120, bottom: 780 },
    { href: '/projects', isIntersecting: true, intersectionRatio: 0.2, top: 780, bottom: 1400 },
  ];

  assert.equal(pickBestVisibleSection(samples, 900, 680, false), '/services');
});

test('pickBestVisibleSection highlights bottom-most intersecting section at bottom of page', () => {
  const samples: SectionVisibilitySample[] = [
    { href: '/about', isIntersecting: true, intersectionRatio: 0.5, top: -150, bottom: 480 },
    { href: '/contact', isIntersecting: true, intersectionRatio: 0.45, top: 480, bottom: 900 },
  ];

  assert.equal(pickBestVisibleSection(samples, 900, 4200, true), '/contact');
});

test('pickBestVisibleSection falls back cleanly when no entries currently intersect', () => {
  const samples: SectionVisibilitySample[] = [
    { href: '/', isIntersecting: false, intersectionRatio: 0, top: -1800, bottom: -1100 },
    { href: '/services', isIntersecting: false, intersectionRatio: 0, top: -1000, bottom: -200 },
    { href: '/skills', isIntersecting: false, intersectionRatio: 0, top: -100, bottom: 100 },
    { href: '/about', isIntersecting: false, intersectionRatio: 0, top: 980, bottom: 1600 },
  ];

  assert.equal(pickBestVisibleSection(samples, 900, 1800, false), '/skills');
});

test('computeIndicatorGeometry calculates aligned pill and underline metrics', () => {
  const geom = computeIndicatorGeometry(120, 84, 10);
  assert.deepEqual(geom, {
    left: 120,
    width: 84,
    underlineLeft: 130,
    underlineWidth: 64,
  });

  // Narrow item clamps inset safely
  const narrow = computeIndicatorGeometry(10, 28, 12);
  assert.equal(narrow.left, 10);
  assert.equal(narrow.width, 28);
  assert.equal(narrow.underlineLeft, 17);
  assert.equal(narrow.underlineWidth, 14);
});

test('getHomeSectionIdForHref resolves expected Home section ids', () => {
  assert.equal(getHomeSectionIdForHref('/'), 'section-home');
  assert.equal(getHomeSectionIdForHref('/services'), 'section-services');
  assert.equal(getHomeSectionIdForHref('/projects'), 'section-projects');
  assert.equal(getHomeSectionIdForHref('/development'), 'section-development');
  assert.equal(getHomeSectionIdForHref('/skills'), 'section-skills');
  assert.equal(getHomeSectionIdForHref('/experience'), 'section-experience');
  assert.equal(getHomeSectionIdForHref('/about'), 'section-about');
  assert.equal(getHomeSectionIdForHref('/team'), 'section-team');
  assert.equal(getHomeSectionIdForHref('/certificates'), 'section-certificates');
  assert.equal(getHomeSectionIdForHref('/contact'), 'section-contact');
  assert.equal(getHomeSectionIdForHref('/privacy-policy'), null);
});
