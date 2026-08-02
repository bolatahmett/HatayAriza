'use client';

import {
  Layers3,
  LoaderCircle,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Mountain,
  Plus,
  Satellite,
} from 'lucide-react';
import { useState } from 'react';
import type { MapType } from '@/components/incident-map/map-canvas';

type MapControlsProps = {
  onLocate: () => void;
  isLocating: boolean;
  mapType: MapType;
  onMapTypeChange: (mapType: MapType) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  disabled?: boolean;
};

const mapTypes = [
  { value: 'roadmap', label: 'Standart', icon: MapIcon },
  { value: 'satellite', label: 'Uydu', icon: Satellite },
  { value: 'terrain', label: 'Arazi', icon: Mountain },
] as const;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2';

export function MapControls({
  onLocate,
  isLocating,
  mapType,
  onMapTypeChange,
  onZoomIn,
  onZoomOut,
  disabled = false,
}: MapControlsProps) {
  const [typesOpen, setTypesOpen] = useState(false);
  const selectedMapType =
    mapTypes.find((option) => option.value === mapType) ?? mapTypes[0];

  function chooseMapType(nextMapType: MapType) {
    onMapTypeChange(nextMapType);
    setTypesOpen(false);
  }

  return (
    <div className="relative flex flex-col items-end gap-2">
      {typesOpen ? (
        <div
          aria-label="Harita türleri"
          className="absolute right-[calc(100%+0.5rem)] top-0 w-36 overflow-hidden rounded-2xl border border-ink/10 bg-paper/97 p-1.5 shadow-civic backdrop-blur"
          id="map-type-options"
        >
          {mapTypes.map((option) => {
            const TypeIcon = option.icon;
            return (
              <button
                aria-pressed={option.value === mapType}
                className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-bold text-ink transition hover:bg-white aria-pressed:bg-terracotta aria-pressed:text-white ${focusRing}`}
                key={option.value}
                onClick={() => chooseMapType(option.value)}
                type="button"
              >
                <TypeIcon aria-hidden="true" className="size-4" />
                {option.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-ink/10 bg-paper/95 shadow-civic backdrop-blur">
        <button
          aria-controls="map-type-options"
          aria-expanded={typesOpen}
          aria-label={`Harita türü: ${selectedMapType.label}`}
          className={`grid size-11 place-items-center border-b border-ink/10 text-ink transition hover:bg-white ${focusRing}`}
          onClick={() => setTypesOpen((open) => !open)}
          title={`Harita türü: ${selectedMapType.label}`}
          type="button"
        >
          <Layers3 aria-hidden="true" className="size-4.5 text-teal" />
        </button>
        <button
          aria-label="Yakınlaştır"
          className={`grid size-11 place-items-center border-b border-ink/10 text-ink transition hover:bg-white ${focusRing}`}
          onClick={onZoomIn}
          title="Yakınlaştır"
          type="button"
        >
          <Plus aria-hidden="true" className="size-5" />
        </button>
        <button
          aria-label="Uzaklaştır"
          className={`grid size-11 place-items-center text-ink transition hover:bg-white ${focusRing}`}
          onClick={onZoomOut}
          title="Uzaklaştır"
          type="button"
        >
          <Minus aria-hidden="true" className="size-5" />
        </button>
      </div>

      <button
        aria-label="Konumumu bul"
        className={`flex min-h-11 items-center gap-2 rounded-full border border-ink/10 bg-paper/95 px-3 text-sm font-bold text-ink shadow-civic backdrop-blur transition hover:-translate-y-0.5 hover:bg-white disabled:cursor-not-allowed disabled:opacity-55 ${focusRing}`}
        disabled={disabled || isLocating}
        onClick={onLocate}
        type="button"
      >
        {isLocating ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <LocateFixed aria-hidden="true" className="size-4 text-terracotta" />
        )}
        <span className="hidden sm:inline">
          {isLocating ? 'Konum aranıyor' : 'Konumum'}
        </span>
      </button>
    </div>
  );
}
