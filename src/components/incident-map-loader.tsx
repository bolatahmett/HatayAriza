'use client';

import dynamic from 'next/dynamic';
import { LoaderCircle, MapPin } from 'lucide-react';

const IncidentMap = dynamic(
  () =>
    import('@/components/incident-map').then((module) => module.IncidentMap),
  {
    ssr: false,
    loading: () => (
      <div
        aria-label="HatayArıza yükleniyor"
        className="grid h-[100dvh] min-h-[38rem] place-items-center bg-mist"
        role="status"
      >
        <div className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-paper px-4 py-3 font-bold text-ink shadow-civic">
          <span className="relative grid size-10 place-items-center rounded-xl bg-terracotta text-white">
            <MapPin aria-hidden="true" className="size-5" />
            <LoaderCircle
              aria-hidden="true"
              className="absolute -right-1 -top-1 size-4 animate-spin rounded-full bg-paper text-teal"
            />
          </span>
          Harita hazırlanıyor…
        </div>
      </div>
    ),
  },
);

export function IncidentMapLoader() {
  return <IncidentMap />;
}
