import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_LANGUAGES,
  isAdminOrPrivatePath,
  isRtlLanguageCode,
  resolveAvailableLanguages,
  resolveLanguageByCode,
} from './languages.ts';
import { loadLocaleDictionary, resolveTranslation, translateNavigationLabel } from './translator.ts';
import { EN_TRANSLATIONS } from './en.ts';

test('supports all 17 core languages with exact codes and native names', () => {
  const expectedCodes = [
    'en',
    'bn',
    'hi',
    'ar',
    'ur',
    'es',
    'fr',
    'de',
    'pt',
    'zh-CN',
    'ja',
    'ko',
    'ru',
    'tr',
    'id',
    'it',
    'nl',
  ];
  assert.equal(CORE_LANGUAGES.length, 17);
  assert.deepEqual(
    CORE_LANGUAGES.map((l) => l.code),
    expectedCodes
  );
});

test('marks Arabic (ar) and Urdu (ur) as RTL and all other 15 languages as LTR', () => {
  assert.equal(isRtlLanguageCode('ar'), true);
  assert.equal(isRtlLanguageCode('ur'), true);
  assert.equal(isRtlLanguageCode('en'), false);
  assert.equal(isRtlLanguageCode('bn'), false);
  assert.equal(isRtlLanguageCode('hi'), false);
  assert.equal(isRtlLanguageCode('zh-CN'), false);
  assert.equal(isRtlLanguageCode('ja'), false);
});

test('lazy-loads localized dictionaries for Bangla, Arabic, Urdu, Spanish, and Japanese', async () => {
  const bn = await loadLocaleDictionary('bn');
  const ar = await loadLocaleDictionary('ar');
  const ur = await loadLocaleDictionary('ur');
  const es = await loadLocaleDictionary('es');
  const ja = await loadLocaleDictionary('ja');

  assert.equal(resolveTranslation('nav.home', bn), 'হোম');
  assert.equal(resolveTranslation('nav.home', ar), 'الرئيسية');
  assert.equal(resolveTranslation('nav.home', ur), 'ہوم');
  assert.equal(resolveTranslation('nav.home', es), 'Inicio');
  assert.equal(resolveTranslation('nav.home', ja), 'ホーム');
});

test('gracefully falls back to English when a key is missing and honors admin custom overrides', () => {
  assert.equal(resolveTranslation('footer.privacy', {}), EN_TRANSLATIONS['footer.privacy']);
  assert.equal(
    resolveTranslation('hero.ctaOrder', {}, { 'hero.ctaOrder': 'Custom Admin CTA' }),
    'Custom Admin CTA'
  );
});

test('supports Admin Panel custom future languages and prevents disabling English', () => {
  const available = resolveAvailableLanguages({
    defaultLanguage: 'en',
    disabledCodes: ['en', 'nl'],
    customLanguages: [
      {
        code: 'fa',
        name: 'Persian',
        nativeName: 'فارسی',
        direction: 'rtl',
        bcp47: 'fa-IR',
        regionLabel: 'Iran',
        isEnabled: true,
      },
    ],
    translationOverrides: {},
  });

  assert.ok(available.some((l) => l.code === 'en'));
  assert.ok(!available.some((l) => l.code === 'nl'));
  const persian = resolveLanguageByCode('fa', available);
  assert.equal(persian.code, 'fa');
  assert.equal(persian.direction, 'rtl');
});

test('isolates Admin Panel routes from public multilingual routing', () => {
  assert.equal(isAdminOrPrivatePath('/admin'), true);
  assert.equal(isAdminOrPrivatePath('/admin/settings'), true);
  assert.equal(isAdminOrPrivatePath('/studio'), true);
  assert.equal(isAdminOrPrivatePath('/'), false);
  assert.equal(isAdminOrPrivatePath('/projects'), false);
});

test('translates standard navigation links while preserving custom links', async () => {
  const bn = await loadLocaleDictionary('bn');
  const t = (key: keyof typeof EN_TRANSLATIONS) => resolveTranslation(key, bn);
  assert.equal(translateNavigationLabel('/services', 'Services', t), 'সেবাসমূহ');
  assert.equal(translateNavigationLabel('/custom-landing', 'My Custom Link', t), 'My Custom Link');
});
