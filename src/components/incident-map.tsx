'use client';

import { MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DeleteReportDialog } from '@/components/incident-map/delete-report-dialog';
import { IncidentDiscoverySheet } from '@/components/incident-map/incident-discovery-sheet';
import {
  MapCanvas,
  type MapCanvasHandle,
  type MapPoint,
  type MapSearchResult,
} from '@/components/incident-map/map-canvas';
import { MapControls } from '@/components/incident-map/map-controls';
import { MapHeader } from '@/components/incident-map/map-header';
import {
  ReportComposer,
  type ReportDraft,
} from '@/components/incident-map/report-composer';
import {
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
import type { IncidentType, Report } from '@/types/report';

const HATAY_CENTER: MapPoint = { lng: 36.2, lat: 36.2 };
const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';
const REPORT_FOCUS_ZOOM = 16;

export function IncidentMap() {
  const mapRef = useRef<MapCanvasHandle | null>(null);
  const searchPreferenceSetRef = useRef(false);
  const [deviceId] = useState(getDeviceId);
  const [reports, setReports] = useState<Report[]>([]);
  const [confirmedReportIds, setConfirmedReportIds] = useState<string[]>(() =>
    getConfirmedReportIds(deviceId),
  );
  const [ownedReportIds, setOwnedReportIds] = useState<string[]>(() =>
    getOwnedReportIds(deviceId),
  );
  const [selectedIncidentType, setSelectedIncidentType] =
    useState<IncidentType | null>(null);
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
  const [searchResults, setSearchResults] = useState<MapSearchResult[]>([]);
  const [isLocating, setIsLocating] = useState(false);
  const [reportPendingDeletion, setReportPendingDeletion] = useState<
    string | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [desktopLayout, setDesktopLayout] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const demoMode = !process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const selectedReport = useMemo(
    () =>
      reports.find((report) => report.id === selectedReportId) ?? null,
    [reports, selectedReportId],
  );

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const syncLayout = () => setDesktopLayout(media.matches);
    // matchMedia is an external browser source whose initial value is only
    // available after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDesktopLayout(media.matches);
    if (!searchPreferenceSetRef.current) setSearchExpanded(media.matches);
    media.addEventListener('change', syncLayout);
    return () => media.removeEventListener('change', syncLayout);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchReports()
      .then((nextReports) => {
        if (!active) return;
        setReports(nextReports);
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

  function selectReport(reportId: string | null) {
    setSelectedReportId(reportId);
    setConfirmState('idle');
    if (!reportId) return;
    const report = reports.find((item) => item.id === reportId);
    if (report) {
      setSelectedIncidentType(report.incident_type);
      focusReport(report, 15);
    }
  }

  function selectReportFromList(report: Report) {
    setSelectedIncidentType(report.incident_type);
    setSelectedReportId(report.id);
    setConfirmState('idle');
    focusReport(report);
  }

  function changeSearchExpanded(expanded: boolean) {
    searchPreferenceSetRef.current = true;
    setSearchExpanded(expanded);
  }

  function focusReport(report: Report, zoom = REPORT_FOCUS_ZOOM) {
    if (
      !Number.isFinite(report.longitude) ||
      !Number.isFinite(report.latitude)
    ) {
      setNotice({ tone: 'error', message: 'Arızanın harita konumu geçersiz.' });
      return;
    }
    const location = { lng: report.longitude, lat: report.latitude };
    setCenter(location);
    mapRef.current?.flyTo(location, zoom);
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
      setSelectedIncidentType(created.incident_type);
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
      setSelectedReportId(null);
      if (
        selectedIncidentType &&
        !nextReports.some(
          (report) =>
            report.status === 'OPEN' &&
            report.incident_type === selectedIncidentType,
        )
      ) {
        setSelectedIncidentType(null);
      }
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
      const map = mapRef.current;
      if (!map) throw new Error('Map is not ready');
      const results = await map.searchPlaces(query);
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

  function chooseSearchResult(result: MapSearchResult) {
    const nextCenter = result.point;
    setCenter(nextCenter);
    setSearchValue(result.placeName);
    setSearchResults([]);
    if (!desktopLayout) setSearchExpanded(false);
    mapRef.current?.flyTo(nextCenter, 15);
  }

  return (
    <div className="relative h-[100dvh] min-h-[38rem] overflow-hidden bg-mist">
      <MapCanvas
        center={center}
        confirmState={confirmState}
        confirmedReportIds={confirmedReportIds}
        filter={selectedIncidentType ?? 'All'}
        onDeleteReport={setReportPendingDeletion}
        onLocationSelect={selectLocation}
        onMapReady={() => undefined}
        onReportSelect={selectReport}
        onToggleConfirmation={(reportId) =>
          void toggleSelectedReportConfirmation(reportId)
        }
        ownedReportIds={ownedReportIds}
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
            expanded={searchExpanded}
            onExpandedChange={changeSearchExpanded}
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

          {searchExpanded && searchResults.length > 0 ? (
            <div className="mt-2 overflow-hidden rounded-2xl border border-ink/10 bg-paper shadow-civic">
              {searchResults.map((result) => (
                <button
                  className="flex min-h-12 w-full items-center gap-2.5 border-b border-ink/10 px-3.5 text-left text-sm font-semibold text-ink/75 transition last:border-b-0 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-terracotta"
                  key={`${result.placeName}-${result.point.lng}-${result.point.lat}`}
                  onClick={() => chooseSearchResult(result)}
                  type="button"
                >
                  <MapPin
                    aria-hidden="true"
                    className="size-4 shrink-0 text-terracotta"
                  />
                  {result.placeName}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="pointer-events-auto mt-3 flex items-center justify-end md:max-w-[27rem]">
          <MapControls
            isLocating={isLocating}
            onLocate={locateCitizen}
          />
        </div>

        <div className="pointer-events-auto mt-2 md:max-w-[27rem]">
          <StatusNotice notice={notice} onDismiss={() => setNotice(null)} />
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-20 md:bottom-6 md:left-6 md:right-auto md:w-[27rem]">
        <IncidentDiscoverySheet
          onBack={() => {
            setSelectedIncidentType(null);
            setSelectedReportId(null);
          }}
          onReport={startReport}
          onSelectReport={selectReportFromList}
          onSelectType={(type) => {
            setSelectedIncidentType(type);
            setSelectedReportId(null);
          }}
          reports={reports}
          selectedReportId={selectedReportId}
          selectedType={selectedIncidentType}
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
