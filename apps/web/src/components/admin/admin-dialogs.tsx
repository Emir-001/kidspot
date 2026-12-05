'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { ConfirmDialog } from '../confirm-dialog';

interface DecisionDialogProps {
  locale: Locale;
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Offers an optional moderator note; it is passed to `onConfirm`. */
  withNote?: boolean;
  onConfirm: (note: string) => void;
  onCancel: () => void;
}

/**
 * Confirmation for a moderation decision (reject / suspend / remove) with an
 * optional note. Mount it with a `key` per target so the note starts empty.
 */
export function DecisionDialog({
  locale,
  open,
  title,
  body,
  confirmLabel,
  danger = true,
  withNote = false,
  onConfirm,
  onCancel,
}: DecisionDialogProps) {
  const t = getDictionary(locale).admin;
  const [note, setNote] = useState('');
  const noteId = useId();
  const hintId = useId();
  return (
    <ConfirmDialog
      open={open}
      title={title}
      confirmLabel={confirmLabel}
      busyLabel={t.working}
      cancelLabel={t.cancel}
      danger={danger}
      onConfirm={() => onConfirm(note)}
      onCancel={onCancel}
    >
      <p>{body}</p>
      {withNote && (
        <div>
          <label htmlFor={noteId} className="field-label">
            {t.noteLabel}
          </label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={500}
            className="input min-h-24 resize-y py-2.5"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-describedby={hintId}
          />
          <p id={hintId} className="mt-1.5 text-ink-muted">
            {t.noteHint}
          </p>
        </div>
      )}
    </ConfirmDialog>
  );
}

interface PhotoViewerProps {
  locale: Locale;
  photo: { url: string; alt: string } | null;
  onClose: () => void;
}

/** Enlarged photo in a native modal `<dialog>`: focus is trapped, Escape closes. */
export function PhotoViewer({ locale, photo, onClose }: PhotoViewerProps) {
  const t = getDictionary(locale).admin;
  const ref = useRef<HTMLDialogElement>(null);
  const open = photo !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal?.();
    if (!open && dialog.open) dialog.close?.();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="ks-dialog"
      style={{ width: 'min(56rem, calc(100vw - 2rem))' }}
      aria-label={photo?.alt ?? t.close}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {photo && (
        <div className="relative">
          <div className="relative h-[min(70dvh,40rem)] w-full overflow-hidden rounded-t-2xl bg-surface-muted">
            <Image src={photo.url} alt={photo.alt} fill sizes="(min-width: 900px) 56rem, 95vw" className="object-contain" />
          </div>
          <div className="flex justify-end p-3">
            <button type="button" className="btn btn-secondary" onClick={onClose} autoFocus>
              <X className="h-4 w-4" aria-hidden="true" />
              {t.close}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
