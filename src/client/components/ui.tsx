import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Copy, X } from "lucide-react";
import { AD_SPACES, SHOW_AD_SPACES } from "../ads";
import { explain } from "../lib/api";
import { isTouchDevice } from "../lib/links";
import { navigate } from "../lib/router";

/** Shows a short message. It can offer one action, such as taking the change back. */
export type Say = (message: string, action?: { label: string; run: () => void }) => void;

/** A link inside the site. Modified clicks keep the browser's own behaviour. */
export function Link({ to, className, onGo, children, ...rest }: { to: string; className?: string; onGo?: () => void; children: ReactNode; "aria-current"?: "page" | undefined; "data-drop"?: string; "data-name"?: string; "data-sort"?: string; onKeyDown?: (e: KeyboardEvent) => void; title?: string }) {
  const go = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
    onGo?.();
  };
  return (
    <a href={to} onClick={go} className={className} {...rest}>
      {children}
    </a>
  );
}

export function AdSpace({ place }: { place: keyof typeof AD_SPACES }) {
  if (!SHOW_AD_SPACES) return null;
  return (
    <aside
      aria-label="Advertisement space"
      className={`flex max-w-full items-center justify-center rounded-control border border-dashed border-line text-sm text-soft ${AD_SPACES[place]}`}
    >
      Advertisement space
    </aside>
  );
}

const SIZES = {
  small: "w-[min(460px,calc(100vw-32px))]",
  wide: "w-[min(680px,calc(100vw-32px))]",
  large: "w-[min(1040px,calc(100vw-32px))] max-sm:w-[calc(100vw-16px)]",
};

export function Dialog({ title, onClose, size = "small", children }: { title: string; onClose: () => void; size?: keyof typeof SIZES; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    // Without this the focus goes to the close button. A touch screen would open its keyboard, so nothing changes there.
    if (!isTouchDevice()) ref.current?.querySelector<HTMLElement>("[data-focus]")?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-labelledby="dialog-title"
      className={`panel ${SIZES[size]} overscroll-contain text-ink`}
    >
      <div className="p-5">
        <div data-title className="sticky top-0 z-10 -mx-5 -mt-5 mb-2 flex items-start justify-between gap-3 bg-raised px-5 pt-5 pb-2">
          <h2 id="dialog-title" className="pt-2 text-xl">
            {title}
          </h2>
          <button className="btn btn-quiet btn-icon" onClick={() => ref.current?.close()} aria-label="Close">
            <X size={20} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** A link that can be copied. */
export function CopyField({ id, label, value, say }: { id: string; label: string; value: string; say: (message: string) => void }) {
  const field = useRef<HTMLInputElement>(null);
  // Browsers offer the clipboard on secure addresses only, which excludes a home network address.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      say("Link copied.");
    } catch {
      field.current?.select();
      say("The link is selected and ready to copy.");
    }
  };
  return (
    <>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="flex gap-2">
        <input ref={field} id={id} className="field" readOnly value={value} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-primary" disabled={!value} onClick={copy}>
          <Copy size={18} aria-hidden />
          Copy
        </button>
      </div>
    </>
  );
}

/** Store artwork, with the game's name as a stand-in when Steam has none or it fails to load. */
export function Art({ src, name, className = "" }: { src: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return (
      <span
        aria-hidden
        data-art
        className={`flex items-center justify-center bg-linear-135 from-primary/50 to-raised p-2 text-center font-display text-xs leading-tight text-ink/80 ${className}`}
      >
        <span className="line-clamp-2">{name}</span>
      </span>
    );
  }
  return (
    <img data-art src={src} alt="" loading="lazy" decoding="async" className={`object-cover ${className}`} onError={() => setFailed(src)} />
  );
}

export function Notice({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="panel mx-auto my-16 max-w-[620px] p-8 text-center">
      <h1 className="text-2xl">{title}</h1>
      <div className="mt-3 text-soft">{children}</div>
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </section>
  );
}

export function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control border border-line p-3">
      <p>{explain(error)}</p>
      <button className="btn" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
}

/** The button that opens a list of games on Steam names how many of them Steam offers at the moment. */
export const getText = (count: number) => (count ? `Get ${plural(count, "game")}` : "Get games");

/** A small box that can be pressed, such as a group in the header. */
export const TILE = "flex min-h-14 min-w-0 items-center gap-2.5 rounded-control border border-line bg-raised/50 px-3 py-1.5 text-left hover:border-link";

/** The box that selects what it touches, see lib/drag.ts. */
export const SelectionBox = ({ ref }: { ref: React.Ref<HTMLDivElement> }) => <div ref={ref} aria-hidden className="pointer-events-none fixed z-30 hidden rounded-sm border border-link bg-primary/25" />;
