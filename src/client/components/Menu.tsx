import { useEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  /** What the button shows. */
  label: ReactNode;
  /** The name of the button, where it shows an icon only. */
  name?: string;
  className?: string;
  /** Hides the panel after a click on one of its buttons. */
  closes?: boolean;
  align?: "left" | "right";
  /** Opens the panel above the button. */
  up?: boolean;
  /** The key that opens it together with Alt, or the keys that the browser uses for this. */
  accessKey?: string;
  children: ReactNode;
}

/** A button that opens a small panel below it, over the page, so that nothing moves. */
export function Menu({ label, name, className = "btn", closes = false, align = "right", up = false, accessKey, children }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className="relative shrink-0"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button ref={button} className={className} aria-expanded={open} aria-haspopup="true" aria-label={name} title={name} accessKey={accessKey} onClick={() => setOpen(!open)}>
        {label}
      </button>
      {open && (
        <div data-menu className={`absolute z-30 ${up ? "bottom-full mb-1" : "top-full mt-1"} w-max max-w-[calc(100vw-32px)] rounded-control border border-line bg-raised p-1.5 text-ink shadow-[0_16px_44px_var(--shade)] ${align === "right" ? "right-0" : "left-0"}`} onClick={(e) => closes && (e.target as Element).closest("button, a") && setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

/** One line of a menu. */
export const MENU_ITEM = "flex min-h-10 w-full items-center gap-3 rounded-control px-3 text-left font-semibold hover:bg-tint hover:text-on-tint disabled:cursor-not-allowed disabled:opacity-50 touch:min-h-11";
