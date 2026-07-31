'use client';

import {
  CheckCircle2,
  Clock3,
  MapPin,
  Megaphone,
  RotateCcw,
  Trash2,
  UsersRound,
} from 'lucide-react';
import { getIncidentColor, getIncidentLabel } from '@/lib/incident-metadata';
import { formatRelativeTime } from '@/lib/report-view';
import type { Report } from '@/types/report';

export type ConfirmState = 'idle' | 'loading' | 'success' | 'error';

type ReportPreviewSheetProps = {
  report: Report | null;
  onReport: () => void;
  onToggleConfirmation: (reportId: string) => void;
  onDelete: (reportId: string) => void;
  confirmState: ConfirmState;
  confirmed: boolean;
  canDelete: boolean;
};

export function ReportPreviewSheet({
  report,
  onReport,
  onToggleConfirmation,
  onDelete,
  confirmState,
  confirmed,
  canDelete,
}: ReportPreviewSheetProps) {
  return (
    <section
      aria-label="Arıza özeti"
      className="safe-bottom rounded-t-[1.75rem] border border-b-0 border-ink/10 bg-paper/97 px-4 pb-4 pt-3 shadow-[0_-18px_60px_-32px_rgba(16,33,59,0.55)] backdrop-blur md:rounded-civic md:border md:p-4"
    >
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink/15 md:hidden" />

      {report ? (
        <div className="mb-4">
          <div className="flex items-start gap-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-2xl text-white shadow-lift"
              style={{ backgroundColor: getIncidentColor(report.incident_type) }}
            >
              <MapPin aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-terracotta">
                    {getIncidentLabel(report.incident_type)}
                  </p>
                  <h2 className="mt-1 line-clamp-2 text-base font-extrabold leading-5 tracking-[-0.02em] text-ink">
                    {report.description}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
                  Açık
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-ink/55">
                <span className="flex items-center gap-1.5">
                  <Clock3 aria-hidden="true" className="size-3.5" />
                  {formatRelativeTime(report.created_at)}
                </span>
                <span className="flex items-center gap-1.5">
                  <UsersRound aria-hidden="true" className="size-3.5" />
                  {report.confirmation_count} kişi doğruladı
                </span>
              </div>
            </div>
          </div>

          <div
            className={canDelete ? 'mt-4 grid grid-cols-[1fr_auto] gap-2' : 'mt-4'}
          >
            <button
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal/20 bg-teal/10 px-4 text-sm font-extrabold text-teal transition hover:bg-teal/15 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2"
              disabled={confirmState === 'loading'}
              onClick={() => onToggleConfirmation(report.id)}
              type="button"
            >
              {confirmed ? (
                <RotateCcw aria-hidden="true" className="size-4" />
              ) : (
                <CheckCircle2 aria-hidden="true" className="size-4" />
              )}
              {confirmState === 'loading'
                ? confirmed
                  ? 'Geri alınıyor…'
                  : 'Doğrulanıyor…'
                : confirmed
                  ? 'Doğrulamayı geri al'
                  : 'Bu arıza devam ediyor'}
            </button>
            {canDelete ? (
              <button
                aria-label="Kaydı sil"
                className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-red-700/15 bg-red-50 text-red-700 transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
                onClick={() => onDelete(report.id)}
                type="button"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mb-4 flex items-start gap-3 border-b border-ink/10 pb-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-mist text-teal">
            <MapPin aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 className="text-base font-extrabold tracking-[-0.02em]">
              Arızayı gördüğünüz noktayı bildirin
            </h2>
            <p className="mt-1 text-sm leading-5 text-ink/60">
              Konumu seçin, kısa bir açıklama ekleyin. Bir dakikadan kısa sürer.
            </p>
          </div>
        </div>
      )}

      <button
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 text-base font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(201,85,50,0.75)] transition hover:-translate-y-0.5 hover:bg-[#b94b2c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
        onClick={onReport}
        type="button"
      >
        <Megaphone aria-hidden="true" className="size-5" />
        Arıza Bildir
      </button>
    </section>
  );
}
