'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { LoaderCircle, Trash2, X } from 'lucide-react';

type DeleteReportDialogProps = {
  open: boolean;
  deleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export function DeleteReportDialog({
  open,
  deleting,
  onOpenChange,
  onConfirm,
}: DeleteReportDialogProps) {
  return (
    <Dialog.Root onOpenChange={onOpenChange} open={open}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-[1.5rem] border border-ink/10 bg-paper p-5 shadow-civic focus:outline-none md:p-6">
          <div className="flex items-start justify-between gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-red-100 text-red-700">
              <Trash2 aria-hidden="true" className="size-5" />
            </span>
            <Dialog.Close asChild>
              <button
                aria-label="Kapat"
                className="grid size-9 place-items-center rounded-full border border-ink/10 bg-white text-ink/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
                disabled={deleting}
                type="button"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Title className="mt-4 text-xl font-extrabold tracking-[-0.03em] text-ink">
            Bildirimi sil
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-ink/65">
            Bu bildirim haritadan kaldırılacak. Bu işlem geri alınamaz.
          </Dialog.Description>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Dialog.Close asChild>
              <button
                className="min-h-12 rounded-2xl border border-ink/15 bg-white px-4 text-sm font-extrabold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
                disabled={deleting}
                type="button"
              >
                Vazgeç
              </button>
            </Dialog.Close>
            <button
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-red-700 px-4 text-sm font-extrabold text-white shadow-lift disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
              disabled={deleting}
              onClick={onConfirm}
              type="button"
            >
              {deleting ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <Trash2 aria-hidden="true" className="size-4" />
              )}
              {deleting ? 'Siliniyor…' : 'Evet, kaydı sil'}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
