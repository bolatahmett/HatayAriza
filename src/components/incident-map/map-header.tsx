'use client';

import { ChevronUp, LoaderCircle, MapPin, Search } from 'lucide-react';
import { useEffect, useRef } from 'react';

type MapHeaderProps = {
  expanded: boolean;
  searchValue: string;
  searching: boolean;
  searchError: string | null;
  onExpandedChange: (expanded: boolean) => void;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  demoMode: boolean;
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2';

export function MapHeader({
  expanded,
  searchValue,
  searching,
  searchError,
  onExpandedChange,
  onSearchChange,
  onSearchSubmit,
  demoMode,
}: MapHeaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasExpandedRef = useRef(expanded);

  useEffect(() => {
    if (expanded) {
      inputRef.current?.focus();
    } else if (wasExpandedRef.current) {
      triggerRef.current?.focus();
    }
    wasExpandedRef.current = expanded;
  }, [expanded]);

  if (!expanded) {
    return (
      <button
        aria-controls="map-search-panel"
        aria-expanded={false}
        className={`flex min-h-11 items-center gap-2 rounded-2xl border border-ink/10 bg-paper/95 px-4 text-sm font-extrabold text-ink shadow-civic backdrop-blur ${focusRing}`}
        onClick={() => onExpandedChange(true)}
        ref={triggerRef}
        type="button"
      >
        <Search aria-hidden="true" className="size-4 text-terracotta" />
        Adres ara
      </button>
    );
  }

  return (
    <header
      className="rounded-civic border border-ink/10 bg-paper/95 p-4 shadow-civic backdrop-blur md:p-5"
      id="map-search-panel"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-terracotta text-white shadow-lift">
              <MapPin aria-hidden="true" className="size-5" strokeWidth={2.4} />
            </span>
            <p className="text-xl font-extrabold tracking-[-0.035em] text-ink">
              HatayArıza
            </p>
          </div>
          <p className="mt-2 text-sm font-medium leading-5 text-ink/65">
            Kent sorunlarını birlikte görünür kılalım
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {demoMode ? (
            <span className="rounded-full border border-teal/20 bg-teal/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-teal">
              Demo
            </span>
          ) : null}
          <button
            aria-controls="map-search-panel"
            aria-expanded={true}
            aria-label="Aramayı kapat"
            className={`grid size-11 shrink-0 place-items-center rounded-xl text-ink/65 transition hover:bg-mist ${focusRing}`}
            onClick={() => onExpandedChange(false)}
            type="button"
          >
            <ChevronUp aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>

      <form
        aria-label="Adres ara"
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSearchSubmit();
        }}
      >
        <div className="flex min-h-12 items-center gap-2 rounded-2xl border border-ink/15 bg-white px-3 shadow-sm transition focus-within:border-terracotta/60 focus-within:ring-2 focus-within:ring-terracotta/15">
          <Search aria-hidden="true" className="size-5 shrink-0 text-ink/45" />
          <input
            className="min-w-0 flex-1 bg-transparent py-3 text-sm font-medium text-ink placeholder:text-ink/40 focus:outline-none"
            maxLength={120}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Adres veya mahalle ara"
            ref={inputRef}
            type="search"
            value={searchValue}
          />
          <button
            aria-label="Ara"
            className={`grid size-11 shrink-0 place-items-center rounded-xl bg-ink text-white transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
            disabled={searching || searchValue.trim().length === 0}
            type="submit"
          >
            {searching ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : (
              <Search aria-hidden="true" className="size-4" />
            )}
          </button>
        </div>
        {searchError ? (
          <p className="mt-2 text-xs font-semibold text-red-700" role="alert">
            {searchError}
          </p>
        ) : null}
      </form>
    </header>
  );
}
