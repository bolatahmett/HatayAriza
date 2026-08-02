'use client';

import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock3,
  Megaphone,
  ShieldCheck,
} from 'lucide-react';
import { getIncidentMetadata } from '@/lib/incident-metadata';
import {
  formatActiveDuration,
  getOpenIncidentCounts,
  getOpenReportsByType,
} from '@/lib/report-view';
import type { IncidentType, Report } from '@/types/report';

type IncidentDiscoverySheetProps = {
  expanded: boolean;
  reports: Report[];
  selectedType: IncidentType | null;
  selectedReportId: string | null;
  onSelectType: (type: IncidentType) => void;
  onBack: () => void;
  onSelectReport: (report: Report) => void;
  onReport: () => void;
  onExpandedChange: (expanded: boolean) => void;
};

export function IncidentDiscoverySheet({
  expanded,
  reports,
  selectedType,
  selectedReportId,
  onSelectType,
  onBack,
  onSelectReport,
  onReport,
  onExpandedChange,
}: IncidentDiscoverySheetProps) {
  const counts = getOpenIncidentCounts(reports);
  const openReportCount = counts.reduce((total, item) => total + item.count, 0);
  const selectedReports = selectedType
    ? getOpenReportsByType(reports, selectedType)
    : [];
  const selectedMetadata = selectedType
    ? getIncidentMetadata(selectedType)
    : null;

  return (
    <section
      aria-label="Arızalar"
      className="safe-bottom rounded-t-[1.75rem] border border-b-0 border-ink/10 bg-paper/97 px-3 pb-3 pt-2 shadow-[0_-18px_60px_-32px_rgba(16,33,59,0.55)] backdrop-blur md:rounded-civic md:border"
    >
      {expanded ? (
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-ink/15 md:hidden" />
      ) : null}

      <button
        aria-controls="incident-discovery-content"
        aria-expanded={expanded}
        aria-label={
          expanded ? 'Açık bildirimleri gizle' : 'Açık bildirimleri göster'
        }
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left transition hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
        onClick={() => onExpandedChange(!expanded)}
        type="button"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-extrabold uppercase tracking-[0.14em] text-terracotta">
            Açık bildirimler
          </span>
          <span className="mt-0.5 block text-sm font-extrabold text-ink">
            {openReportCount} açık arıza
          </span>
        </span>
        {expanded ? (
          <ChevronDown aria-hidden="true" className="size-5 text-ink/45" />
        ) : (
          <ChevronUp aria-hidden="true" className="size-5 text-ink/45" />
        )}
      </button>

      {expanded ? (
        <div className="mt-2" id="incident-discovery-content">
      {selectedType && selectedMetadata ? (
        <div>
          <div className="mb-3 flex items-center gap-2">
            <button
              aria-label="Türlere dön"
              className="grid size-11 shrink-0 place-items-center rounded-xl text-ink/65 transition hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
              onClick={onBack}
              type="button"
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
            </button>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-terracotta">
                Arıza listesi
              </p>
              <h2 className="text-base font-extrabold text-ink">
                {selectedMetadata.label} arızaları
              </h2>
            </div>
          </div>

          <ul
            aria-label={`${selectedMetadata.label} arızaları`}
            className="mb-3 max-h-[min(31dvh,17rem)] space-y-2 overflow-y-auto overscroll-contain pr-1"
          >
            {selectedReports.map((report) => (
              <li key={report.id}>
                <button
                  aria-label={`${report.description}, ${report.confirmation_count} doğrulama`}
                  aria-pressed={report.id === selectedReportId}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-ink/10 bg-white/75 px-3 py-2.5 text-left transition hover:border-terracotta/30 hover:bg-white aria-pressed:border-terracotta/45 aria-pressed:bg-terracotta/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
                  onClick={() => onSelectReport(report)}
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="h-9 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: selectedMetadata.color }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-extrabold leading-5 text-ink">
                      {report.description}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-ink/55">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck aria-hidden="true" className="size-3.5" />
                        {report.confirmation_count} doğrulama
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 aria-hidden="true" className="size-3.5" />
                        {formatActiveDuration(report.created_at)} aktif
                      </span>
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-ink/35"
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
          ) : (
        <div className="mb-3">
          <div className="mb-3">
            <h2 className="text-base font-extrabold text-ink">
              Arıza türleri
            </h2>
          </div>

          {counts.length > 0 ? (
            <div className="grid max-h-[min(26dvh,13rem)] grid-cols-2 gap-2 overflow-y-auto overscroll-contain pr-1">
              {counts.map(({ type, count }) => {
                const metadata = getIncidentMetadata(type);
                const IncidentIcon = metadata.icon;
                return (
                  <button
                    aria-label={`${metadata.label}, ${count} arıza`}
                    className="flex min-h-14 items-center gap-2.5 rounded-2xl border border-ink/10 bg-white/75 px-3 text-left transition hover:border-terracotta/30 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
                    key={type}
                    onClick={() => onSelectType(type)}
                    type="button"
                  >
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-xl text-white"
                      style={{ backgroundColor: metadata.color }}
                    >
                      <IncidentIcon aria-hidden="true" className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold text-ink">
                        {metadata.label}
                      </span>
                      <span className="block text-xs font-semibold text-ink/50">
                        {count} arıza
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-ink/30"
                    />
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="rounded-2xl border border-ink/10 bg-white/70 px-4 py-3 text-sm font-semibold text-ink/60">
              Henüz açık arıza bulunmuyor.
            </p>
          )}
        </div>
      )}
        </div>
      ) : null}

      <button
        className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 text-sm font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(201,85,50,0.75)] transition hover:-translate-y-0.5 hover:bg-[#b94b2c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
        onClick={onReport}
        type="button"
      >
        <Megaphone aria-hidden="true" className="size-5" />
        Arıza Bildir
      </button>
    </section>
  );
}
