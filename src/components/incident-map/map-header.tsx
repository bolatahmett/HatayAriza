'use client';

import { LoaderCircle, MapPin, Search } from 'lucide-react';

type MapHeaderProps = {
  searchValue: string;
  searching: boolean;
  searchError: string | null;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  demoMode: boolean;
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2';

export function MapHeader({
  searchValue,
  searching,
  searchError,
  onSearchChange,
  onSearchSubmit,
  demoMode,
}: MapHeaderProps) {
  return (
    <header className="rounded-civic border border-ink/10 bg-paper/95 p-4 shadow-civic backdrop-blur md:p-5">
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
        {demoMode ? (
          <span className="shrink-0 rounded-full border border-teal/20 bg-teal/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-teal">
            Demo
          </span>
        ) : null}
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
            type="search"
            value={searchValue}
          />
          <button
            aria-label="Ara"
            className={`grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-white transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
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
