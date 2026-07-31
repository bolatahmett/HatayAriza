'use client';

import { MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { IncidentFilters } from '@/components/incident-map/incident-filters';
import { DeleteReportDialog } from '@/components/incident-map/delete-report-dialog';
import {
  MapCanvas,
  type MapCanvasHandle,
  type MapPoint,
} from '@/components/incident-map/map-canvas';
import { MapControls } from '@/components/incident-map/map-controls';
import { MapHeader } from '@/components/incident-map/map-header';
import {
  ReportComposer,
  type ReportDraft,
} from '@/components/incident-map/report-composer';
import {
  ReportPreviewSheet,
  type ConfirmState,
} from '@/components/incident-map/report-preview-sheet';
import {
  StatusNotice,
  type StatusNoticeValue,
} from '@/components/incident-map/status-notice';
import {
  confirmReport,
  createReport,
  deleteReport,
  fetchReports,
  getConfirmedReportIds,
  getOwnedReportIds,
  unconfirmReport,
} from '@/lib/reports';
import { uploadReportPhoto } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import type { IncidentFilter, Report } from '@/types/report';

const HATAY_CENTER: MapPoint = { lng: 36.2, lat: 36.2 };

type SearchResult = {
  place_name: string;
  center: [number, number];
};

export function IncidentMap() {
  const mapRef = useRef<MapCanvasHandle | null>(null);
  const [deviceId] = useState(getDeviceId);
  const [reports, setReports] = useState<Report[]>([]);
  const [confirmedReportIds, setConfirmedReportIds] = useState<string[]>(() =>
    getConfirmedReportIds(deviceId),
  );
  const [ownedReportIds, setOwnedReportIds] = useState<string[]>(() =>
    getOwnedReportIds(deviceId),
  );
  const [filter, setFilter] = useState<IncidentFilter>('All');
  const [center, setCenter] = useState<MapPoint>(HATAY_CENTER);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<MapPoint | null>(
    null,
  );
  const [selectingLocation, setSelectingLocation] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>('idle');
  const [notice, setNotice] = useState<StatusNoticeValue | null>({
    tone: 'info',
    message: 'Arıza kayıtları yükleniyor…',
  });
  const [searchValue, setSearchValue] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isLocating, setIsLocating] = useState(false);
  const [reportPendingDeletion, setReportPendingDeletion] = useState<
    string | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const demoMode = !process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

  const selectedReport = useMemo(
    () =>
      reports.find((report) => report.id === selectedReportId) ??
      reports[0] ??
      null,
    [reports, selectedReportId],
  );

  useEffect(() => {
    let active = true;
    void fetchReports()
      .then((nextReports) => {
        if (!active) return;
        setReports(nextReports);
        setSelectedReportId((current) => current ?? nextReports[0]?.id ?? null);
        setNotice(null);
      })
      .catch(() => {
        if (!active) return;
        setNotice({
          tone: 'error',
          message: 'Arıza kayıtları yüklenemedi. Lütfen tekrar deneyin.',
        });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    const channel = client
      .channel('reports-updates')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reports' },
        (payload) => {
          const inserted = payload.new as Report;
          setReports((current) =>
            current.some((report) => report.id === inserted.id)
              ? current
              : [inserted, ...current],
          );
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'reports' },
        (payload) => {
          const updated = payload.new as Report;
          setReports((current) =>
            current.map((report) =>
              report.id === updated.id ? updated : report,
            ),
          );
        },
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, []);

  function startReport() {
    setSelectedLocation(null);
    setSelectingLocation(true);
    setComposerOpen(false);
    setComposerError(null);
    setNotice({
      tone: 'info',
      message: 'Haritada arızanın olduğu noktaya dokunun.',
    });
  }

  function selectLocation(location: MapPoint) {
    if (!selectingLocation) return;
    setSelectedLocation(location);
    setCenter(location);
    setSelectingLocation(false);
    setNotice(null);
    setComposerError(null);
    setComposerOpen(true);
    mapRef.current?.flyTo(location, 16);
  }

  function selectReport(reportId: string) {
    setSelectedReportId(reportId);
    setConfirmState('idle');
    const report = reports.find((item) => item.id === reportId);
    if (report) {
      const location = { lng: report.longitude, lat: report.latitude };
      setCenter(location);
      mapRef.current?.flyTo(location, 15);
    }
  }

  async function submitReport(draft: ReportDraft) {
    if (!selectedLocation) return;
    setSubmitting(true);
    setComposerError(null);

    try {
      const photoUrl = draft.photoFile
        ? await uploadReportPhoto(draft.photoFile, deviceId)
        : null;
      const created = await createReport({
        latitude: selectedLocation.lat,
        longitude: selectedLocation.lng,
        incident_type: draft.incidentType,
        description: draft.description,
        photo_url: photoUrl,
        status: 'OPEN',
        device_id: deviceId,
        confirmation_count: 0,
      });

      setReports((current) =>
        current.some((report) => report.id === created.id)
          ? current
          : [created, ...current],
      );
      setSelectedReportId(created.id);
      setOwnedReportIds((current) =>
        current.includes(created.id) ? current : [...current, created.id],
      );
      setSelectedLocation(null);
      setComposerOpen(false);
      setNotice({ tone: 'success', message: 'Bildiriminiz alındı.' });
    } catch (error) {
      setComposerError(
        'Bildirim gönderilemedi. Lütfen tekrar deneyin.',
      );
      throw error;
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleSelectedReportConfirmation(reportId: string) {
    const alreadyConfirmed = confirmedReportIds.includes(reportId);
    setConfirmState('loading');
    setNotice(null);
    try {
      const updated = alreadyConfirmed
        ? await unconfirmReport(reportId, deviceId)
        : await confirmReport(reportId, deviceId);
      setReports((current) =>
        current.map((report) => (report.id === reportId ? updated : report)),
      );
      setConfirmState('success');
      setConfirmedReportIds((current) =>
        alreadyConfirmed
          ? current.filter((id) => id !== reportId)
          : current.includes(reportId)
            ? current
            : [...current, reportId],
      );
      setNotice(
        alreadyConfirmed
          ? { tone: 'success', message: 'Doğrulama geri alındı.' }
          : {
              tone: 'success',
              message: 'Bildirim doğrulandı. Teşekkürler.',
            },
      );
    } catch (error) {
      setConfirmState('error');
      const code = getErrorCode(error);
      setNotice({
        tone: 'error',
        message:
          code === 'ALREADY_CONFIRMED'
            ? 'Bu bildirimi daha önce doğruladınız.'
            : code === 'NOT_CONFIRMED'
              ? 'Bu doğrulama zaten geri alınmış.'
            : code === 'DAILY_LIMIT'
              ? 'Bugünkü doğrulama sınırına ulaştınız.'
              : 'Doğrulama gönderilemedi. Lütfen tekrar deneyin.',
      });
    }
  }

  async function deleteOwnedReport() {
    if (!reportPendingDeletion) return;
    setDeleting(true);
    setNotice(null);
    try {
      await deleteReport(reportPendingDeletion, deviceId);
      const nextReports = reports.filter(
        (report) => report.id !== reportPendingDeletion,
      );
      setReports(nextReports);
      setOwnedReportIds((current) =>
        current.filter((id) => id !== reportPendingDeletion),
      );
      setConfirmedReportIds((current) =>
        current.filter((id) => id !== reportPendingDeletion),
      );
      setSelectedReportId(nextReports[0]?.id ?? null);
      setReportPendingDeletion(null);
      setNotice({ tone: 'success', message: 'Bildiriminiz silindi.' });
    } catch (error) {
      const code = getErrorCode(error);
      setNotice({
        tone: 'error',
        message:
          code === 'FORBIDDEN'
            ? 'Yalnızca kendi bildiriminizi silebilirsiniz.'
            : 'Bildirim silinemedi. Lütfen tekrar deneyin.',
      });
    } finally {
      setDeleting(false);
    }
  }

  function locateCitizen() {
    if (!navigator.geolocation) {
      setNotice({
        tone: 'warning',
        message: 'Bu tarayıcı konum bulmayı desteklemiyor.',
      });
      return;
    }

    setIsLocating(true);
    setNotice({ tone: 'info', message: 'Konumunuz bulunuyor…' });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCenter = {
          lng: position.coords.longitude,
          lat: position.coords.latitude,
        };
        setCenter(nextCenter);
        setIsLocating(false);
        setNotice(null);
        mapRef.current?.flyTo(nextCenter, 15);
      },
      () => {
        setIsLocating(false);
        setNotice({
          tone: 'warning',
          message:
            'Konum izni verilmedi. Haritadan konumu seçebilirsiniz.',
        });
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function searchPlace() {
    const query = searchValue.trim();
    if (!query) return;

    setSearching(true);
    setSearchError(null);
    setSearchResults([]);
    try {
      const response = await fetch(
        `/api/geocode?query=${encodeURIComponent(query)}`,
      );
      if (!response.ok) throw new Error('Geocode failed');
      const payload = (await response.json()) as {
        features?: SearchResult[];
      };
      const results = Array.isArray(payload.features)
        ? payload.features.filter(
            (item) =>
              typeof item.place_name === 'string' &&
              Array.isArray(item.center) &&
              item.center.length === 2,
          )
        : [];
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError('Bu aramayla eşleşen bir konum bulunamadı.');
      }
    } catch {
      setSearchError('Adres aranamadı. Lütfen tekrar deneyin.');
    } finally {
      setSearching(false);
    }
  }

  function chooseSearchResult(result: SearchResult) {
    const nextCenter = { lng: result.center[0], lat: result.center[1] };
    setCenter(nextCenter);
    setSearchValue(result.place_name);
    setSearchResults([]);
    mapRef.current?.flyTo(nextCenter, 15);
  }

  return (
    <div className="relative h-[100dvh] min-h-[38rem] overflow-hidden bg-mist">
      <MapCanvas
        center={center}
        filter={filter}
        onLocationSelect={selectLocation}
        onMapReady={() => undefined}
        onReportSelect={selectReport}
        ref={mapRef}
        reports={reports}
        selectedLocation={selectedLocation}
        selectedReportId={selectedReport?.id ?? null}
        selectingLocation={selectingLocation}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 md:p-6">
        <div className="pointer-events-auto w-full md:max-w-[27rem]">
          <MapHeader
            demoMode={demoMode}
            onSearchChange={(value) => {
              setSearchValue(value);
              setSearchError(null);
              if (!value.trim()) setSearchResults([]);
            }}
            onSearchSubmit={() => void searchPlace()}
            searchError={searchError}
            searching={searching}
            searchValue={searchValue}
          />

          {searchResults.length > 0 ? (
            <div className="mt-2 overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-civic">
              {searchResults.map((result) => (
                <button
                  className="flex min-h-12 w-full items-center gap-2.5 border-b border-ink/10 px-3.5 text-left text-sm font-semibold text-ink/75 transition last:border-b-0 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-terracotta"
                  key={`${result.place_name}-${result.center.join('-')}`}
                  onClick={() => chooseSearchResult(result)}
                  type="button"
                >
                  <MapPin
                    aria-hidden="true"
                    className="size-4 shrink-0 text-terracotta"
                  />
                  {result.place_name}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="pointer-events-auto mt-3 flex items-center gap-2 md:max-w-[48rem]">
          <div className="min-w-0 flex-1">
            <IncidentFilters onChange={setFilter} value={filter} />
          </div>
          <MapControls
            isLocating={isLocating}
            onLocate={locateCitizen}
          />
        </div>

        <div className="pointer-events-auto mt-2 md:max-w-[27rem]">
          <StatusNotice notice={notice} />
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-20 md:bottom-6 md:left-6 md:right-auto md:w-[27rem]">
        <ReportPreviewSheet
          canDelete={
            selectedReport ? ownedReportIds.includes(selectedReport.id) : false
          }
          confirmState={confirmState}
          confirmed={
            selectedReport
              ? confirmedReportIds.includes(selectedReport.id)
              : false
          }
          onDelete={setReportPendingDeletion}
          onToggleConfirmation={(reportId) =>
            void toggleSelectedReportConfirmation(reportId)
          }
          onReport={startReport}
          report={selectedReport}
        />
      </div>

      <ReportComposer
        error={composerError}
        location={selectedLocation}
        onOpenChange={(open) => {
          if (!submitting) {
            setComposerOpen(open);
            if (!open) setComposerError(null);
          }
        }}
        onSubmit={submitReport}
        open={composerOpen}
        submitting={submitting}
      />

      <DeleteReportDialog
        deleting={deleting}
        onConfirm={() => void deleteOwnedReport()}
        onOpenChange={(open) => {
          if (!open && !deleting) setReportPendingDeletion(null);
        }}
        open={Boolean(reportPendingDeletion)}
      />
    </div>
  );
}

function getDeviceId() {
  const key = 'hatayariza-device-id';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const nextId = createUuid();
    window.localStorage.setItem(key, nextId);
    return nextId;
  } catch {
    return createUuid();
  }
}

function createUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return [...bytes]
    .map((byte, index) => {
      const separator = [4, 6, 8, 10].includes(index) ? '-' : '';
      return `${separator}${byte.toString(16).padStart(2, '0')}`;
    })
    .join('');
}

function getErrorCode(error: unknown) {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return null;
}
