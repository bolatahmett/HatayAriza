'use client';

import {
  Bolt,
  Construction,
  Droplets,
  Ellipsis,
  Layers3,
  Radio,
  Waves,
} from 'lucide-react';
import { INCIDENT_FILTERS } from '@/lib/incident-metadata';
import { cn } from '@/lib/utils';
import type { IncidentFilter } from '@/types/report';

type IncidentFiltersProps = {
  value: IncidentFilter;
  onChange: (filter: IncidentFilter) => void;
};

const icons = {
  All: Layers3,
  Water: Droplets,
  Electricity: Bolt,
  Road: Construction,
  Internet: Radio,
  Sewer: Waves,
  Other: Ellipsis,
} satisfies Record<IncidentFilter, typeof Layers3>;

export function IncidentFilters({
  value,
  onChange,
}: IncidentFiltersProps) {
  return (
    <div
      aria-label="Arıza türüne göre filtrele"
      className="flex gap-2 overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
    >
      {INCIDENT_FILTERS.map((filter) => {
        const Icon = icons[filter.value];
        const selected = filter.value === value;
        return (
          <button
            aria-pressed={selected}
            className={cn(
              'flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold shadow-sm transition',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2',
              selected
                ? 'border-ink bg-ink text-white'
                : 'border-ink/10 bg-paper/95 text-ink/70 hover:border-ink/25 hover:text-ink',
            )}
            key={filter.value}
            onClick={() => onChange(filter.value)}
            type="button"
          >
            <Icon aria-hidden="true" className="size-4" />
            {filter.label}
          </button>
        );
      })}
    </div>
  );
}
