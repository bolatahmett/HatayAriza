'use client';

import { MapPin } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountControl } from '@/components/auth/account-control';
import { AuthSheet } from '@/components/auth/auth-sheet';
import { useAuth } from '@/components/auth/auth-provider';
import { DeleteReportDialog } from '@/components/incident-map/delete-report-dialog';
import { IncidentDiscoverySheet } from '@/components/incident-map/incident-discovery-sheet';
import {
  MapCanvas,
  type MapCanvasHandle,
  type MapPoint,
  type MapSearchResult,
  type MapType,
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
  fetchMyReportState,
  fetchReports,
  ReportActionError,
  toPublicReport,
  unconfirmReport,
} from '@/lib/reports';
import type { AuthProviderName, PendingAuthIntent } from '@/lib/auth-intent';
import {
  consumeReportDraft,
  saveReportDraft,
  type StoredReportDraft,
} from '@/lib/report-draft-session';
import { removeReportPhoto, uploadReportPhoto } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import type { IncidentType, Report } from '@/types/report';

const HATAY_CENTER: MapPoint = { lng: 36.2, lat: 36.2 };
const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';
const REPORT_FOCUS_ZOOM = 16;

function geolocationFailureMessage(code: number): string {
  switch (code) {
    case 1:
      return 'Konum izni kapalı. Tarayıcı veya site ayarlarından konum erişimini açıp tekrar deneyin.';
    case 2:
      return 'Konumunuz belirlenemedi. GPS veya ağ bağlantınızı kontrol edip tekrar deneyin.';
    case 3:
      return 'Konum alınırken zaman aşımı oluştu. Lütfen tekrar deneyin.';
    default:
      return 'Konumunuz alınamadı. Lütfen tekrar deneyin.';
  }
}

export function IncidentMap() {
  const mapRef = useRef<MapCanvasHandle | null>(null);
  const searchPreferenceSetRef = useRef(false);
  const resumedUserRef = useRef<string | null>(null);
  const relationshipUserRef = useRef<string | null>(null);
  const deletionUserRef = useRef<string | null>(null);
  const confirmationSequenceRef = useRef(0);
  const pendingConfirmationOperationsRef = useRef<Map<string, number>>(
    new Map(),
  );
  const currentConfirmationOperationRef = useRef<{
    token: number;
    userId: string;
    relationshipUserId: string | null;
    reportId: string;
  } | null>(null);
  const {
    status: authStatus,
    user,
    authReturnFailed,
    signIn,
    signOut,
    consumePendingIntent,
    clearAuthReturnError,
  } = useAuth();
  const authUserId = user?.id;
  const currentAuthUserIdRef = useRef<string | null>(authUserId ?? null);
  currentAuthUserIdRef.current = authUserId ?? null;
  const [reports, setReports] = useState<Report[]>([]);
  const [reportsLoadSucceeded, setReportsLoadSucceeded] = useState(false);
  const [confirmedReportIds, setConfirmedReportIds] = useState<string[]>([]);
  const [ownedReportIds, setOwnedReportIds] = useState<string[]>([]);
  const [relationshipStateLoaded, setRelationshipStateLoaded] = useState(false);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [authIntent, setAuthIntent] = useState<PendingAuthIntent | null>(null);
  const [pendingProvider, setPendingProvider] =
    useState<AuthProviderName | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] =
    useState<StoredReportDraft | null>(null);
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
  const [confirmStateOwner, setConfirmStateOwner] = useState<{
    token: number;
    userId: string;
    reportId: string;
  } | null>(null);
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
  const [incidentsExpanded, setIncidentsExpanded] = useState(false);
  const [mapType, setMapType] = useState<MapType>('roadmap');
  const demoMode = !process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const selectedReport = useMemo(
    () =>
      reports.find((report) => report.id === selectedReportId) ?? null,
    [reports, selectedReportId],
  );
  const relationshipStateCurrent =
    authStatus === 'authenticated' &&
    Boolean(authUserId) &&
    relationshipStateLoaded &&
    relationshipUserRef.current === authUserId;
  const activeConfirmedReportIds = useMemo(
    () => (relationshipStateCurrent ? confirmedReportIds : []),
    [confirmedReportIds, relationshipStateCurrent],
  );
  const activeOwnedReportIds = useMemo(
    () => (relationshipStateCurrent ? ownedReportIds : []),
    [ownedReportIds, relationshipStateCurrent],
  );
  const visibleConfirmState =
    relationshipStateCurrent &&
    confirmStateOwner?.userId === authUserId &&
    confirmStateOwner.reportId === selectedReportId &&
    (confirmState !== 'loading' ||
      currentConfirmationOperationRef.current?.token ===
        confirmStateOwner.token)
      ? confirmState
      : 'idle';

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
        setReportsLoadSucceeded(true);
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
    let active = true;
    if (deletionUserRef.current !== authUserId) {
      deletionUserRef.current = null;
    }
    if (
      currentConfirmationOperationRef.current &&
      currentConfirmationOperationRef.current.userId !== authUserId
    ) {
      currentConfirmationOperationRef.current = null;
    }
    if (authStatus !== 'authenticated' || !authUserId) {
      resumedUserRef.current = null;
      relationshipUserRef.current = null;
      queueMicrotask(() => {
        if (!active) return;
        setConfirmedReportIds([]);
        setOwnedReportIds([]);
        setRelationshipStateLoaded(authStatus !== 'loading');
      });
      return () => {
        active = false;
      };
    }

    relationshipUserRef.current = null;
    queueMicrotask(() => {
      if (active) setRelationshipStateLoaded(false);
    });
    void fetchMyReportState()
      .then((state) => {
        if (!active) return;
        setConfirmedReportIds(state.confirmedReportIds);
        setOwnedReportIds(state.ownedReportIds);
      })
      .catch(() => {
        if (!active) return;
        setConfirmedReportIds([]);
        setOwnedReportIds([]);
        setNotice({
          tone: 'error',
          message: 'Hesap bilgileri yüklenemedi. Lütfen tekrar deneyin.',
        });
      })
      .finally(() => {
        if (active) {
          relationshipUserRef.current = authUserId;
          setRelationshipStateLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [authStatus, authUserId]);

  useEffect(() => {
    if (!authReturnFailed) return;
    consumePendingIntent();
    resumedUserRef.current = authUserId ?? null;
    queueMicrotask(() => {
      setNotice({
        tone: 'error',
        message: 'Giriş tamamlanamadı. Lütfen tekrar deneyin.',
      });
      clearAuthReturnError();
    });
  }, [authReturnFailed, authUserId, clearAuthReturnError, consumePendingIntent]);

  useEffect(() => {
    if (!authSheetOpen || !authIntent || pendingProvider) return;
    queueMicrotask(() => {
      setAuthError(
        authStatus === 'unavailable'
          ? 'Giriş hizmeti şu anda kullanılamıyor.'
          : null,
      );
    });
  }, [authIntent, authSheetOpen, authStatus, pendingProvider]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    const channel = client
      .channel('reports-updates')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reports' },
        (payload) => {
          const inserted = toPublicReport(payload.new);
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
          const updated = toPublicReport(payload.new);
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

  function requestStartReport() {
    if (authStatus !== 'authenticated') {
      openAuthSheet({ kind: 'report', createdAt: Date.now() });
      return;
    }
    startReport();
  }

  function requestAccountSignIn() {
    openAuthSheet({ kind: 'account', createdAt: Date.now() });
  }

  const openAuthSheet = useCallback((intent: PendingAuthIntent) => {
    setAuthIntent(intent);
    setAuthError(
      authStatus === 'unavailable'
        ? 'Giriş hizmeti şu anda kullanılamıyor.'
        : null,
    );
    setAuthSheetOpen(true);
  }, [authStatus]);

  async function chooseAuthProvider(provider: AuthProviderName) {
    if (!authIntent) return;
    if (authStatus === 'unavailable') {
      setAuthError('Giriş hizmeti şu anda kullanılamıyor.');
      return;
    }
    if (authStatus === 'loading') {
      setAuthError('Hesap durumu yükleniyor. Lütfen bekleyin.');
      return;
    }
    setPendingProvider(provider);
    setAuthError(null);
    try {
      await signIn(provider, authIntent);
    } catch {
      setAuthError('Giriş başlatılamadı. Lütfen tekrar deneyin.');
      setPendingProvider(null);
    }
  }

  function changeAuthSheetOpen(open: boolean) {
    if (pendingProvider) return;
    setAuthSheetOpen(open);
    if (!open) {
      setAuthIntent(null);
      setPendingProvider(null);
      setAuthError(null);
    }
  }

  async function signOutAccount() {
    try {
      await signOut();
    } finally {
      setConfirmedReportIds([]);
      setOwnedReportIds([]);
      setAuthIntent(null);
      setAuthSheetOpen(false);
      setRestoredDraft(null);
      deletionUserRef.current = null;
      currentConfirmationOperationRef.current = null;
      setConfirmStateOwner(null);
    }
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
    focusReport(report);
  }

  function changeSearchExpanded(expanded: boolean) {
    searchPreferenceSetRef.current = true;
    setSearchExpanded(expanded);
    if (expanded && !desktopLayout) setIncidentsExpanded(false);
  }

  function changeIncidentsExpanded(expanded: boolean) {
    setIncidentsExpanded(expanded);
    if (expanded && !desktopLayout) setSearchExpanded(false);
  }

  function changeMapType(nextMapType: MapType) {
    setMapType(nextMapType);
    mapRef.current?.setMapType(nextMapType);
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
    if (!user) {
      preserveDraftAndRequestAuth(draft);
      throw new ReportActionError(
        'AUTH_REQUIRED',
        'Arıza bildirmek için yeniden giriş yapmalısınız.',
      );
    }
    setSubmitting(true);
    setComposerError(null);
    let uploadedPhotoPath: string | null = null;

    try {
      const uploadedPhoto = draft.photoFile
        ? await uploadReportPhoto(draft.photoFile)
        : null;
      uploadedPhotoPath = uploadedPhoto?.path ?? null;
      const created = await createReport({
        latitude: selectedLocation.lat,
        longitude: selectedLocation.lng,
        incident_type: draft.incidentType,
        description: draft.description,
        photo_path: uploadedPhotoPath,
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
      if (uploadedPhotoPath) {
        try {
          await removeReportPhoto(uploadedPhotoPath);
        } catch {
          // The reservation and quota remain append-only; later maintenance
          // can remove an orphan if this best-effort Storage cleanup fails.
        }
      }
      const code = getErrorCode(error);
      if (code === 'AUTH_REQUIRED') {
        preserveDraftAndRequestAuth(draft);
        setComposerError('Arıza bildirmek için yeniden giriş yapmalısınız.');
      } else if (code === 'DAILY_REPORT_LIMIT') {
        setComposerError('Günlük arıza bildirim sınırına ulaştınız.');
      } else if (code === 'INVALID_INPUT') {
        setComposerError('Konumu ve açıklamayı kontrol edip tekrar deneyin.');
      } else if (code === 'PROCESSING' || code === 'PHOTO_INVALID') {
        setComposerError(
          'Fotoğraf işlenemedi veya doğrulanamadı. Lütfen yeniden seçin.',
        );
      } else if (code === 'STORAGE_QUOTA') {
        setComposerError(
          'Fotoğraf yükleme sınırına ulaşıldı. Lütfen daha sonra tekrar deneyin.',
        );
      } else {
        setComposerError('Bildirim gönderilemedi. Lütfen tekrar deneyin.');
      }
      throw error;
    } finally {
      setSubmitting(false);
    }
  }

  function preserveDraftAndRequestAuth(draft: ReportDraft) {
    if (!selectedLocation) return;
    saveReportDraft(window.sessionStorage, {
      incidentType: draft.incidentType,
      description: draft.description,
      location: selectedLocation,
      hadPhoto: Boolean(draft.photoFile),
      createdAt: Date.now(),
    });
    openAuthSheet({ kind: 'report', createdAt: Date.now() });
  }

  async function toggleSelectedReportConfirmation(reportId: string) {
    if (authStatus !== 'authenticated' || !authUserId) {
      openAuthSheet({ kind: 'confirm', reportId, createdAt: Date.now() });
      return;
    }
    if (!relationshipStateCurrent) {
      setNotice({
        tone: 'info',
        message: 'Hesap bilgileri yükleniyor. Lütfen bekleyin.',
      });
      return;
    }
    const actionUserId = authUserId;
    const actionRelationshipUserId = relationshipUserRef.current;
    const operationKey = JSON.stringify([actionUserId, reportId]);
    if (pendingConfirmationOperationsRef.current.has(operationKey)) return;
    const pendingOperation = currentConfirmationOperationRef.current;
    if (
      pendingOperation?.userId === actionUserId &&
      pendingOperation.reportId === reportId
    ) {
      return;
    }
    const operation = {
      token: ++confirmationSequenceRef.current,
      userId: actionUserId,
      relationshipUserId: actionRelationshipUserId,
      reportId,
    };
    currentConfirmationOperationRef.current = operation;
    pendingConfirmationOperationsRef.current.set(operationKey, operation.token);
    const actionStillCurrent = () =>
      currentConfirmationOperationRef.current?.token === operation.token &&
      actionAccountStillCurrent();
    const actionAccountStillCurrent = () =>
      currentAuthUserIdRef.current === actionUserId &&
      actionRelationshipUserId === actionUserId &&
      relationshipUserRef.current === actionRelationshipUserId;
    const alreadyConfirmed = activeConfirmedReportIds.includes(reportId);
    setConfirmStateOwner({
      token: operation.token,
      userId: actionUserId,
      reportId,
    });
    setConfirmState('loading');
    setNotice(null);
    try {
      const updated = alreadyConfirmed
        ? await unconfirmReport(reportId)
        : await confirmReport(reportId);
      setReports((current) =>
        current.map((report) => (report.id === reportId ? updated : report)),
      );
      if (actionAccountStillCurrent()) {
        setConfirmedReportIds((current) =>
          alreadyConfirmed
            ? current.filter((id) => id !== reportId)
            : current.includes(reportId)
              ? current
              : [...current, reportId],
        );
      }
      if (!actionStillCurrent()) return;
      currentConfirmationOperationRef.current = null;
      setConfirmState('success');
      setNotice(
        alreadyConfirmed
          ? { tone: 'success', message: 'Doğrulama geri alındı.' }
          : {
              tone: 'success',
              message: 'Bildirim doğrulandı. Teşekkürler.',
            },
      );
    } catch (error) {
      if (!actionStillCurrent()) return;
      currentConfirmationOperationRef.current = null;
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
              : code === 'AUTH_REQUIRED'
                ? 'Doğrulamak için yeniden giriş yapmalısınız.'
              : 'Doğrulama gönderilemedi. Lütfen tekrar deneyin.',
      });
      if (code === 'AUTH_REQUIRED') {
        openAuthSheet({ kind: 'confirm', reportId, createdAt: Date.now() });
      }
    } finally {
      if (
        pendingConfirmationOperationsRef.current.get(operationKey) ===
        operation.token
      ) {
        pendingConfirmationOperationsRef.current.delete(operationKey);
      }
    }
  }

  const resumeConfirmation = useCallback(async (
    report: Report,
    actionUserId: string,
    actionRelationshipUserId: string | null,
  ) => {
    const operationKey = JSON.stringify([actionUserId, report.id]);
    if (pendingConfirmationOperationsRef.current.has(operationKey)) return;
    const pendingOperation = currentConfirmationOperationRef.current;
    if (
      pendingOperation?.userId === actionUserId &&
      pendingOperation.reportId === report.id
    ) {
      return;
    }
    const operation = {
      token: ++confirmationSequenceRef.current,
      userId: actionUserId,
      relationshipUserId: actionRelationshipUserId,
      reportId: report.id,
    };
    currentConfirmationOperationRef.current = operation;
    pendingConfirmationOperationsRef.current.set(operationKey, operation.token);
    const actionStillCurrent = () =>
      currentConfirmationOperationRef.current?.token === operation.token &&
      actionAccountStillCurrent();
    const actionAccountStillCurrent = () =>
      currentAuthUserIdRef.current === actionUserId &&
      actionRelationshipUserId === actionUserId &&
      relationshipUserRef.current === actionRelationshipUserId;
    setConfirmStateOwner({
      token: operation.token,
      userId: actionUserId,
      reportId: report.id,
    });
    setConfirmState('loading');
    try {
      const updated = await confirmReport(report.id);
      setReports((current) =>
        current.map((item) => (item.id === report.id ? updated : item)),
      );
      if (actionAccountStillCurrent()) {
        setConfirmedReportIds((current) =>
          current.includes(report.id) ? current : [...current, report.id],
        );
      }
      if (!actionStillCurrent()) return;
      currentConfirmationOperationRef.current = null;
      setConfirmState('success');
      setNotice({
        tone: 'success',
        message: 'Bildirim doğrulandı. Teşekkürler.',
      });
    } catch (error) {
      if (!actionStillCurrent()) return;
      currentConfirmationOperationRef.current = null;
      const code = getErrorCode(error);
      if (code === 'ALREADY_CONFIRMED') {
        setConfirmedReportIds((current) =>
          current.includes(report.id) ? current : [...current, report.id],
        );
        setConfirmState('success');
      } else {
        setConfirmState('error');
      }
      setNotice({
        tone: 'error',
        message:
          code === 'ALREADY_CONFIRMED'
            ? 'Bu bildirimi daha önce doğruladınız.'
            : code === 'DAILY_LIMIT'
              ? 'Bugünkü doğrulama sınırına ulaştınız.'
              : code === 'AUTH_REQUIRED'
                ? 'Doğrulamak için yeniden giriş yapmalısınız.'
                : code === 'NOT_FOUND'
                  ? 'Bu arıza artık kullanılamıyor.'
            : 'Doğrulama gönderilemedi. Lütfen tekrar deneyin.',
      });
      if (code === 'AUTH_REQUIRED') {
        openAuthSheet({
          kind: 'confirm',
          reportId: report.id,
          createdAt: Date.now(),
        });
      }
    } finally {
      if (
        pendingConfirmationOperationsRef.current.get(operationKey) ===
        operation.token
      ) {
        pendingConfirmationOperationsRef.current.delete(operationKey);
      }
    }
  }, [openAuthSheet]);

  async function deleteOwnedReport() {
    if (
      !reportPendingDeletion ||
      deletionUserRef.current !== authUserId ||
      !activeOwnedReportIds.includes(reportPendingDeletion)
    ) {
      return;
    }
    setDeleting(true);
    setNotice(null);
    try {
      await deleteReport(reportPendingDeletion);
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
      deletionUserRef.current = null;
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

  function requestDeleteReport(reportId: string) {
    if (!authUserId || !activeOwnedReportIds.includes(reportId)) return;
    deletionUserRef.current = authUserId;
    setReportPendingDeletion(reportId);
  }

  useEffect(() => {
    if (
      authStatus !== 'authenticated' ||
      !authUserId ||
      !reportsLoadSucceeded ||
      !relationshipStateLoaded ||
      relationshipUserRef.current !== authUserId ||
      resumedUserRef.current === authUserId
    ) {
      return;
    }

    resumedUserRef.current = authUserId;
    const intent = authIntent ?? consumePendingIntent();
    if (!intent) return;
    const draft =
      intent.kind === 'report'
        ? consumeReportDraft(window.sessionStorage)
        : null;
    const report =
      intent.kind === 'confirm'
        ? reports.find((item) => item.id === intent.reportId)
        : null;
    const alreadyConfirmed = report
      ? activeConfirmedReportIds.includes(report.id)
      : false;

    queueMicrotask(() => {
      setAuthSheetOpen(false);
      setAuthIntent(null);
      setPendingProvider(null);

      if (intent.kind === 'account') return;

      if (intent.kind === 'report') {
        if (!draft) {
          startReport();
          return;
        }
        setRestoredDraft(draft);
        setSelectedLocation(draft.location);
        setCenter(draft.location);
        setSelectingLocation(false);
        setComposerError(null);
        setComposerOpen(true);
        mapRef.current?.flyTo(draft.location, REPORT_FOCUS_ZOOM);
        setNotice(
          draft.hadPhoto
            ? {
                tone: 'warning',
                message:
                  'Güvenlik nedeniyle fotoğrafı yeniden seçmeniz gerekiyor.',
              }
            : null,
        );
        return;
      }

      if (!report || report.status !== 'OPEN') {
        setNotice({ tone: 'error', message: 'Bu arıza artık kullanılamıyor.' });
        return;
      }
      setSelectedIncidentType(report.incident_type);
      setSelectedReportId(report.id);
      focusReport(report);
      if (!alreadyConfirmed) {
        void resumeConfirmation(
          report,
          authUserId,
          relationshipUserRef.current,
        );
      }
    });
  }, [
    authUserId,
    authStatus,
    activeConfirmedReportIds,
    authIntent,
    consumePendingIntent,
    relationshipStateLoaded,
    reports,
    reportsLoadSucceeded,
    resumeConfirmation,
  ]);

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
      (error) => {
        setIsLocating(false);
        setNotice({
          tone: 'warning',
          message: geolocationFailureMessage(error.code),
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
        confirmState={visibleConfirmState}
        confirmedReportIds={activeConfirmedReportIds}
        filter={selectedIncidentType ?? 'All'}
        onDeleteReport={requestDeleteReport}
        onLocationSelect={selectLocation}
        onMapReady={() => mapRef.current?.setMapType(mapType)}
        onReportSelect={selectReport}
        onToggleConfirmation={(reportId) =>
          void toggleSelectedReportConfirmation(reportId)
        }
        ownedReportIds={activeOwnedReportIds}
        ref={mapRef}
        reports={reports}
        selectedLocation={selectedLocation}
        selectedReportId={selectedReport?.id ?? null}
        selectingLocation={selectingLocation}
      />

      <section
        aria-label="Harita araması"
        className={`pointer-events-none absolute left-0 z-20 w-full p-3 md:top-0 md:w-[30rem] md:p-6 ${searchExpanded ? 'top-14' : 'top-0'}`}
      >
        <div
          className={`pointer-events-auto md:w-full md:max-w-[27rem] ${searchExpanded ? 'w-full' : 'w-fit'}`}
        >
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

        <div className="pointer-events-auto mt-2 md:max-w-[27rem]">
          <StatusNotice notice={notice} onDismiss={() => setNotice(null)} />
        </div>
      </section>

      <section
        aria-label="Hesap işlemleri"
        className="pointer-events-auto absolute right-3 top-3 z-30 md:right-6 md:top-6"
      >
        <AccountControl
          email={user?.email}
          onSignIn={requestAccountSignIn}
          onSignOut={() => void signOutAccount()}
          status={authStatus}
        />
      </section>

      <section
        aria-label="Harita kontrolleri"
        className={`pointer-events-auto absolute right-3 z-20 md:right-6 md:top-1/2 md:-translate-y-1/2 ${
          incidentsExpanded
            ? 'top-[4.5rem] translate-y-0'
            : searchExpanded
              ? 'top-[55%] -translate-y-1/2'
              : 'top-1/2 -translate-y-1/2'
        }`}
      >
        <MapControls
          isLocating={isLocating}
          mapType={mapType}
          onLocate={locateCitizen}
          onMapTypeChange={changeMapType}
          onZoomIn={() => mapRef.current?.zoomIn()}
          onZoomOut={() => mapRef.current?.zoomOut()}
        />
      </section>

      <div className="absolute inset-x-0 bottom-0 z-20 md:bottom-6 md:left-6 md:right-auto md:w-[27rem]">
        <IncidentDiscoverySheet
          expanded={incidentsExpanded}
          onBack={() => {
            setSelectedIncidentType(null);
            setSelectedReportId(null);
          }}
          onReport={requestStartReport}
          onExpandedChange={changeIncidentsExpanded}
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
        restoredDraft={restoredDraft}
        submitting={submitting}
      />

      {authIntent ? (
        <AuthSheet
          error={authError}
          intent={authIntent}
          onOpenChange={changeAuthSheetOpen}
          onProvider={(provider) => void chooseAuthProvider(provider)}
          open={authSheetOpen}
          pendingProvider={pendingProvider}
        />
      ) : null}

      <DeleteReportDialog
        deleting={deleting}
        onConfirm={() => void deleteOwnedReport()}
        onOpenChange={(open) => {
          if (!open && !deleting) setReportPendingDeletion(null);
          if (!open && !deleting) deletionUserRef.current = null;
        }}
        open={Boolean(
          reportPendingDeletion &&
            deletionUserRef.current === authUserId &&
            activeOwnedReportIds.includes(reportPendingDeletion),
        )}
      />
    </div>
  );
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
