import { useEffect, useRef, type ReactNode } from "react";
import "./ConfirmDialog.css";

type Props = {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** A proper pop-up for "are you sure?" moments (no browser alert boxes). */
export default function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger,
  busy,
  confirmDisabled,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="cd"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      aria-labelledby="cd-title"
    >
      <h2 id="cd-title">{title}</h2>
      <div className="cd-body">{children}</div>
      <div className="cd-actions">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onCancel}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="button"
          className={danger ? "btn cd-danger" : "btn btn-primary"}
          onClick={onConfirm}
          disabled={busy || confirmDisabled}
          autoFocus={!confirmDisabled}
        >
          {busy ? "Please wait…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
