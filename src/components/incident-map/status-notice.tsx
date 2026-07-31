import {
  AlertCircle,
  CheckCircle2,
  Info,
  TriangleAlert,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatusNoticeValue = {
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
};

type StatusNoticeProps = {
  notice: StatusNoticeValue | null;
  onDismiss: () => void;
};

const toneStyles = {
  info: 'border-teal/25 bg-teal text-white',
  success: 'border-emerald-700/20 bg-emerald-700 text-white',
  warning: 'border-amber-600/20 bg-amber-500 text-ink',
  error: 'border-red-700/20 bg-red-700 text-white',
};

const icons = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  error: AlertCircle,
};

export function StatusNotice({ notice, onDismiss }: StatusNoticeProps) {
  if (!notice) return null;
  const Icon = icons[notice.tone];

  return (
    <div
      aria-live={notice.tone === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'flex items-start gap-2 rounded-2xl border px-3.5 py-3 text-sm font-semibold shadow-civic',
        toneStyles[notice.tone],
      )}
      role={notice.tone === 'error' ? 'alert' : 'status'}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 flex-1">{notice.message}</span>
      <button
        aria-label="Bildirimi kapat"
        className="-m-2 grid size-11 shrink-0 place-items-center rounded-xl transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        onClick={onDismiss}
        type="button"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
