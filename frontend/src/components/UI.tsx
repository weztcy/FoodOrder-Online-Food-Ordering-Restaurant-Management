import { useEffect, useRef, ReactNode, useState } from "react";
import {
  X,
  LoaderCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  UtensilsCrossed,
  AlertCircle,
} from "lucide-react";
import { labels, Data } from "../lib/api";
export function Logo() {
  return (
    <span className="logo">
      <span className="logo-icon">
        <UtensilsCrossed size={21} />
      </span>
      foodorder<span className="logo-dot">.</span>
    </span>
  );
}
export function Status({ value }: { value: string }) {
  return (
    <span className={"status status-" + value?.toLowerCase()}>
      {labels[value] || value}
    </span>
  );
}
export function Loading() {
  return (
    <div className="state-box">
      <LoaderCircle className="spin" size={28} />
      <p>Menyiapkan yang terbaik untukmu…</p>
    </div>
  );
}
export function Empty({
  title = "Belum ada data",
  description,
  children,
}: {
  title?: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="state-box empty">
      <span className="empty-icon">
        <UtensilsCrossed size={28} />
      </span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}
export function ErrorBox({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="error-box">
      <AlertCircle size={18} />
      <span>{message}</span>
      {retry && (
        <button onClick={retry} className="text-button">
          Coba lagi
        </button>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="modal-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        className={"dialog " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="dialog-head">
          <h2>{title}</h2>
          <button
            className="icon-btn"
            aria-label="Tutup dialog"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder = "Cari…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-input">
      <Search size={19} />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button aria-label="Hapus pencarian" onClick={() => onChange("")}>
          <X size={16} />
        </button>
      )}
    </div>
  );
}
export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function Pager({
  page,
  total,
  size = 30,
  setPage,
}: {
  page: number;
  total: number;
  size?: number;
  setPage: (p: number) => void;
}) {
  if (total <= size) return null;
  return (
    <div className="pager">
      <span>
        {total} hasil · Halaman {page} dari {Math.ceil(total / size)}
      </span>
      <button
        aria-label="Halaman sebelumnya"
        disabled={page === 1}
        onClick={() => setPage(page - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <button
        aria-label="Halaman berikutnya"
        disabled={page * size >= total}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
export function SaveButton({
  busy,
  label = "Simpan perubahan",
}: {
  busy: boolean;
  label?: string;
}) {
  return (
    <button className="btn btn-primary" disabled={busy} type="submit">
      {busy ? (
        <>
          <LoaderCircle size={17} className="spin" /> Menyimpan…
        </>
      ) : (
        label
      )}
    </button>
  );
}
export function useForm(
  initial: Data,
  onSave: (data: Data) => Promise<unknown>,
) {
  const [form, setForm] = useState<Data>(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const set = (k: string, v: unknown) =>
    setForm((f: Data) => ({ ...f, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave(form);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { form, set, setForm, busy, error, submit };
}
