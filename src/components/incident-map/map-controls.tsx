'use client';

import { LoaderCircle, LocateFixed } from 'lucide-react';

type MapControlsProps = {
  onLocate: () => void;
  isLocating: boolean;
  disabled?: boolean;
};

export function MapControls({
  onLocate,
  isLocating,
  disabled = false,
}: MapControlsProps) {
  return (
    <button
      aria-label="Konumumu bul"
      className="flex min-h-11 items-center gap-2 rounded-full border border-ink/10 bg-paper/95 px-3.5 text-sm font-bold text-ink shadow-civic backdrop-blur transition hover:-translate-y-0.5 hover:bg-white disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
      disabled={disabled || isLocating}
      onClick={onLocate}
      type="button"
    >
      {isLocating ? (
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      ) : (
        <LocateFixed aria-hidden="true" className="size-4 text-terracotta" />
      )}
      {isLocating ? 'Konum aranıyor' : 'Konumum'}
    </button>
  );
}
