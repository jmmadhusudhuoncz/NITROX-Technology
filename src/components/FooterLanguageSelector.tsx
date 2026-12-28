import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronUp, Globe, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

/**
 * Compact, accessible, mobile-friendly Language Selector placed cleanly inside the Footer.
 * Displays native names for all enabled languages (17 core + Admin custom additions)
 * with instant switching and RTL indication for Arabic and Urdu.
 */
export function FooterLanguageSelector() {
  const { language, languages, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (item) =>
        item.nativeName.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [languages, query]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        data-testid="footer-language-selector-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('footer.selectLanguage')}: ${language.nativeName}`}
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#050814] hover:bg-[#164BFF] border border-[#050814] hover:border-[#164BFF] text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]"
      >
        <Globe className="w-3.5 h-3.5 text-[#B7FF00] shrink-0" aria-hidden="true" />
        <span className="max-w-[130px] truncate">{language.nativeName}</span>
        <span className="font-mono text-[10px] uppercase text-white/70">
          {language.code}
        </span>
        <ChevronUp
          className={`w-3.5 h-3.5 text-white/75 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#B7FF00]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('footer.selectLanguage')}
          data-testid="footer-language-popover"
          className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:end-0 z-50 w-[min(92vw,300px)] rounded-2xl bg-[#070E26] border border-[#164BFF]/70 shadow-[0_24px_60px_rgba(5,8,20,0.95)] overflow-hidden text-left"
          dir="ltr"
        >
          <div className="p-2.5 border-b border-white/10">
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#050814] border border-[#164BFF]/40">
              <Search className="w-3.5 h-3.5 text-[#B7FF00] shrink-0" aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('footer.searchLanguage')}
                aria-label={t('footer.searchLanguage')}
                className="w-full bg-transparent text-xs text-white placeholder-white/45 focus:outline-none"
              />
            </div>
          </div>

          <ul
            role="listbox"
            aria-label={t('footer.selectLanguage')}
            className="max-h-64 overflow-y-auto p-1.5 space-y-0.5"
          >
            {filtered.map((item) => {
              const isSelected = item.code === language.code;
              return (
                <li key={item.code} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    data-testid={`footer-lang-option-${item.code}`}
                    onClick={() => {
                      setLanguage(item.code);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#164BFF] text-white font-bold'
                        : 'text-white/85 hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className="truncate font-semibold"
                        dir={item.direction}
                      >
                        {item.nativeName}
                      </span>
                      <span className="text-[10.5px] text-white/55 truncate">
                        {item.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.direction === 'rtl' && (
                        <span className="px-1.5 py-0.5 rounded bg-[#B7FF00]/15 text-[#B7FF00] font-mono text-[9px] font-bold uppercase">
                          {t('footer.rtlBadge')}
                        </span>
                      )}
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#B7FF00]" aria-hidden="true" />
                      )}
                    </div>
                  </button>
                </li>
              );
            })}

            {filtered.length === 0 && (
              <li className="px-3 py-4 text-center text-xs text-white/55">
                No matching language found.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
