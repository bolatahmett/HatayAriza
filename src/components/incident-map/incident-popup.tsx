import {
  CheckCircle2,
  Clock3,
  RotateCcw,
  Trash2,
  UsersRound,
} from 'lucide-react';
import { getIncidentMetadata } from '@/lib/incident-metadata';
import { formatActiveDuration } from '@/lib/report-view';
import type { Report, ReportStatus } from '@/types/report';

const STATUS_LABELS: Record<ReportStatus, string> = {
  OPEN: 'Açık',
  IN_PROGRESS: 'İnceleniyor',
  RESOLVED: 'Çözüldü',
};

type IncidentPopupProps = {
  report: Report;
  confirmState: 'idle' | 'loading' | 'success' | 'error';
  confirmed: boolean;
  canDelete: boolean;
  onToggleConfirmation: (reportId: string) => void;
  onDelete: (reportId: string) => void;
};

export function IncidentPopup({
  report,
  confirmState,
  confirmed,
  canDelete,
  onToggleConfirmation,
  onDelete,
}: IncidentPopupProps) {
  const metadata = getIncidentMetadata(report.incident_type);
  const IncidentIcon = metadata.icon;

  return (
    <article className="incident-map-popup" aria-label="Arıza detayları">
      <div className="flex items-start gap-3">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-xl text-white"
          style={{ backgroundColor: metadata.color }}
        >
          <IncidentIcon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-sm font-extrabold text-ink">
              {metadata.label} arızası
            </h2>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
              {STATUS_LABELS[report.status]}
            </span>
          </div>
          <p className="mt-1.5 max-w-[17rem] text-sm font-semibold leading-5 text-ink/75">
            {report.description}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-semibold text-ink/55">
        <span className="inline-flex items-center gap-1">
          <Clock3 aria-hidden="true" className="size-3.5" />
          {formatActiveDuration(report.created_at)} aktif
        </span>
        <span className="inline-flex items-center gap-1">
          <UsersRound aria-hidden="true" className="size-3.5" />
          {report.confirmation_count} kişi doğruladı
        </span>
      </div>

      <div className={canDelete ? 'mt-3 grid grid-cols-[1fr_auto] gap-2' : 'mt-3'}>
        <button
          className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-teal/20 bg-teal/10 px-3 text-xs font-extrabold text-teal transition hover:bg-teal/15 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"
          disabled={confirmState === 'loading'}
          onClick={() => onToggleConfirmation(report.id)}
          type="button"
        >
          {confirmed ? (
            <RotateCcw aria-hidden="true" className="size-3.5" />
          ) : (
            <CheckCircle2 aria-hidden="true" className="size-3.5" />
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
            className="grid min-h-10 min-w-10 place-items-center rounded-xl border border-red-700/15 bg-red-50 text-red-700 transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
            onClick={() => onDelete(report.id)}
            type="button"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
    </article>
  );
}
