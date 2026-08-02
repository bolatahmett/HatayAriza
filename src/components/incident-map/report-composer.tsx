'use client';

import * as Dialog from '@radix-ui/react-dialog';
import {
  Camera,
  LoaderCircle,
  MapPin,
  Send,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { INCIDENT_FILTERS } from '@/lib/incident-metadata';
import type { StoredReportDraft } from '@/lib/report-draft-session';
import type { IncidentType } from '@/types/report';

export type ReportDraft = {
  incidentType: IncidentType;
  description: string;
  photoFile: File | null;
};

type ReportComposerProps = {
  open: boolean;
  location: { lng: number; lat: number } | null;
  submitting: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (draft: ReportDraft) => Promise<void>;
  restoredDraft?: StoredReportDraft | null;
};

export function ReportComposer({
  open,
  location,
  submitting,
  error,
  onOpenChange,
  onSubmit,
  restoredDraft = null,
}: ReportComposerProps) {
  const [incidentType, setIncidentType] = useState<IncidentType>('Water');
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const appliedDraftCreatedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      !restoredDraft ||
      appliedDraftCreatedAtRef.current === restoredDraft.createdAt
    ) {
      return;
    }
    appliedDraftCreatedAtRef.current = restoredDraft.createdAt;
    setIncidentType(restoredDraft.incidentType);
    setDescription(restoredDraft.description);
    setPhotoFile(null);
  }, [restoredDraft]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanDescription = description.trim();
    if (!cleanDescription) {
      setDescriptionError('Sorunu kısaca açıklayın.');
      return;
    }
    if (cleanDescription.length < 10) {
      setDescriptionError('Açıklama en az 10 karakter olmalıdır.');
      return;
    }
    if (!location) return;

    setDescriptionError(null);
    try {
      await onSubmit({
        incidentType,
        description: cleanDescription,
        photoFile,
      });
      setIncidentType('Water');
      setDescription('');
      setPhotoFile(null);
    } catch {
      // The parent surfaces a durable error while this form keeps its values.
    }
  }

  const descriptionHelpId = descriptionError
    ? 'report-description-error'
    : 'report-description-help';

  return (
    <Dialog.Root onOpenChange={onOpenChange} open={open}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/45 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=open]:animate-in" />
        <Dialog.Content className="safe-bottom fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-[1.75rem] border border-b-0 border-ink/10 bg-paper p-5 shadow-[0_-24px_70px_-30px_rgba(16,33,59,0.7)] focus:outline-none md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[min(92vw,34rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[1.75rem] md:border md:p-6">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15 md:hidden" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-xl font-extrabold tracking-[-0.035em] text-ink">
                Arıza detayları
              </Dialog.Title>
              <Dialog.Description className="mt-1.5 text-sm leading-5 text-ink/60">
                Ekiplerin sorunu hızlı anlayabilmesi için kısa ve net bilgi verin.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                aria-label="Kapat"
                className="grid size-10 shrink-0 place-items-center rounded-full border border-ink/10 bg-white text-ink/60 transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
                type="button"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </Dialog.Close>
          </div>

          {location ? (
            <div className="mt-5 flex items-center gap-3 rounded-2xl border border-teal/15 bg-teal/10 px-3.5 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-teal text-white">
                <MapPin aria-hidden="true" className="size-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-teal">
                  Seçilen konum
                </p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink/70">
                  {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                </p>
              </div>
            </div>
          ) : null}

          <form className="mt-5 space-y-5" onSubmit={handleSubmit}>
            <div>
              <label
                className="mb-2 block text-sm font-extrabold text-ink"
                htmlFor="report-incident-type"
              >
                Arıza türü
              </label>
              <select
                className="min-h-12 w-full rounded-2xl border border-ink/15 bg-white px-3.5 text-sm font-semibold text-ink shadow-sm focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                id="report-incident-type"
                onChange={(event) =>
                  setIncidentType(event.target.value as IncidentType)
                }
                value={incidentType}
              >
                {INCIDENT_FILTERS.filter(
                  (filter) => filter.value !== 'All',
                ).map((filter) => (
                  <option key={filter.value} value={filter.value}>
                    {filter.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label
                  className="text-sm font-extrabold text-ink"
                  htmlFor="report-description"
                >
                  Açıklama
                </label>
                <span className="text-xs font-semibold tabular-nums text-ink/45">
                  {description.length}/500
                </span>
              </div>
              <textarea
                aria-describedby={descriptionHelpId}
                aria-invalid={Boolean(descriptionError)}
                className="min-h-28 w-full resize-y rounded-2xl border border-ink/15 bg-white px-3.5 py-3 text-sm leading-6 text-ink shadow-sm placeholder:text-ink/35 focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/20"
                id="report-description"
                maxLength={500}
                minLength={10}
                onChange={(event) => {
                  setDescription(event.target.value);
                  if (
                    descriptionError &&
                    event.target.value.trim().length >= 10
                  ) {
                    setDescriptionError(null);
                  }
                }}
                placeholder="Örn. Ana caddede su borusu patladı, yolun sağ şeridi su altında."
                value={description}
              />
              {descriptionError ? (
                <p
                  className="mt-2 text-sm font-semibold text-red-700"
                  id="report-description-error"
                >
                  {descriptionError}
                </p>
              ) : (
                <p
                  className="mt-2 text-xs leading-5 text-ink/50"
                  id="report-description-help"
                >
                  Yakındaki bir yapı veya sokak adı eklerseniz ekipler daha kolay
                  bulur.
                </p>
              )}
            </div>

            <div>
              <label
                className="mb-2 block text-sm font-extrabold text-ink"
                htmlFor="report-photo"
              >
                Fotoğraf ekle (isteğe bağlı)
              </label>
              <label
                className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-ink/20 bg-white/65 px-4 transition hover:border-terracotta/50 hover:bg-white"
                htmlFor="report-photo"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mist text-teal">
                  <Camera aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0 text-sm font-semibold text-ink/65">
                  {photoFile ? photoFile.name : 'Fotoğraf seçin veya çekin'}
                </span>
              </label>
              <input
                accept="image/*"
                className="sr-only"
                id="report-photo"
                onChange={(event) =>
                  setPhotoFile(event.target.files?.[0] ?? null)
                }
                type="file"
              />
            </div>

            {error ? (
              <p
                className="rounded-2xl border border-red-700/15 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-800"
                role="alert"
              >
                {error}
              </p>
            ) : null}

            <button
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 text-base font-extrabold text-white shadow-[0_12px_28px_-14px_rgba(201,85,50,0.75)] transition hover:bg-[#b94b2c] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
              disabled={submitting || !location}
              type="submit"
            >
              {submitting ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-5 animate-spin"
                />
              ) : (
                <Send aria-hidden="true" className="size-5" />
              )}
              {submitting ? 'Gönderiliyor…' : 'Bildirimi gönder'}
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
