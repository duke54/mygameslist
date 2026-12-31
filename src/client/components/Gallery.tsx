import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Eye, Maximize2, Play, X } from "lucide-react";
import type { GameDetails, GameImage, GameVideo } from "../../shared/types";
import { plural } from "./ui";

type Piece = { kind: "video"; video: GameVideo } | { kind: "image"; image: GameImage };

/** Videos and images of a game: one large, the others in a strip below it. */
export function Gallery({ details, name }: { details: GameDetails; name: string }) {
  const [all, setAll] = useState(false);
  const [at, setAt] = useState(0);
  const [large, setLarge] = useState(false);
  const strip = useRef<HTMLUListElement>(null);
  const pieces: Piece[] = [
    ...details.videos.filter((v) => all || !v.mature).map((video) => ({ kind: "video", video }) as const),
    ...details.images.filter((i) => all || !i.mature).map((image) => ({ kind: "image", image }) as const),
  ];
  const marked = details.videos.filter((v) => v.mature).length + details.images.filter((i) => i.mature).length;
  const piece = pieces[at];

  // Moves only the strip. scrollIntoView could move the window as well.
  const show = (to: number) => {
    setAt(to);
    const list = strip.current;
    const item = list?.children[to] as HTMLElement | undefined;
    if (list && item) list.scrollTo({ left: item.offsetLeft - (list.clientWidth - item.clientWidth) / 2, behavior: "smooth" });
  };
  const step = (by: number) => show((at + by + pieces.length) % pieces.length);
  const keys = (e: KeyboardEvent) => {
    // The arrow keys belong to the video while it is in use.
    if (e.target instanceof HTMLVideoElement || pieces.length < 2) return;
    if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else return;
    e.preventDefault();
  };

  if (pieces.length === 0 && marked === 0) return null;
  const title = (p: Piece, i: number) => (p.kind === "video" ? `Video: ${p.video.name}` : `Image ${i + 1 - pieces.filter((x) => x.kind === "video").length}`);
  const arrows = pieces.length > 1 && (
    <>
      <Arrow side="left" onClick={() => step(-1)} />
      <Arrow side="right" onClick={() => step(1)} />
    </>
  );
  return (
    <section aria-label="Images and videos" onKeyDown={keys}>
      {piece && (
        <div className="relative aspect-video max-h-[62dvh] w-full overflow-hidden rounded-card bg-black">
          {piece.kind === "video" ? (
            <Player key={piece.video.stream ?? piece.video.preview} video={piece.video} />
          ) : (
            <button className="group/large block size-full" onClick={() => setLarge(true)} aria-label={`Enlarge ${title(piece, at).toLowerCase()} of ${name}`}>
              <img src={piece.image.large} alt="" className="size-full object-contain" />
              <span className="absolute right-3 bottom-3 rounded-control bg-page/85 p-2">
                <Maximize2 size={18} aria-hidden />
              </span>
            </button>
          )}
          {arrows}
        </div>
      )}
      {pieces.length > 1 && (
        <ul ref={strip} className="relative mt-2 flex gap-2 overflow-x-auto overscroll-x-contain pb-2">
          {pieces.map((p, i) => (
            <li key={i} className="shrink-0">
              <button
                className={`relative block aspect-video w-[112px] overflow-hidden rounded-control border-2 sm:w-[136px] ${i === at ? "border-link" : "border-transparent opacity-70 hover:opacity-100"}`}
                aria-label={title(p, i)}
                aria-current={i === at || undefined}
                onClick={() => show(i)}
              >
                {(p.kind === "image" || p.video.poster) && <img src={p.kind === "image" ? p.image.small : p.video.poster!} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
                {p.kind === "video" && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                    <Play size={24} fill="currentColor" aria-hidden />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {marked > 0 && !all && (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-soft">
          {plural(marked, "more image or video", "more images and videos")} {marked === 1 ? "is" : "are"} marked as not suitable for all ages.
          {details.adultsOnly ? (
            " Steam's store page shows them."
          ) : (
            <button className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-link underline" onClick={() => setAll(true)}>
              <Eye size={16} aria-hidden />
              Show them
            </button>
          )}
        </p>
      )}
      {large && piece?.kind === "image" && (
        <Lightbox onClose={() => setLarge(false)} onStep={pieces.length > 1 ? step : undefined}>
          <img src={piece.image.large} alt={`${title(piece, at)} of ${name}`} className="max-h-full max-w-full object-contain" />
        </Lightbox>
      )}
      {large && piece?.kind === "video" && (
        <Lightbox onClose={() => setLarge(false)} onStep={step}>
          <div className="aspect-video max-h-full w-full max-w-[calc((100dvh-16px)*16/9)]">
            <Player key={piece.video.stream ?? piece.video.preview} video={piece.video} />
          </div>
        </Lightbox>
      )}
    </section>
  );
}

function Arrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      className={`absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-control bg-page/75 hover:bg-page ${side === "left" ? "left-2" : "right-2"}`}
      onClick={onClick}
      aria-label={side === "left" ? "Previous image" : "Next image"}
    >
      <Icon size={24} aria-hidden />
    </button>
  );
}

/** One image over the whole screen. */
function Lightbox({ onClose, onStep, children }: { onClose: () => void; onStep?: (by: number) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Large image"
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-2 text-ink"
      onClose={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onCancel={(e) => e.stopPropagation()}
    >
      <div className="flex size-full items-center justify-center" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {children}
      </div>
      {onStep && (
        <>
          <Arrow side="left" onClick={() => onStep(-1)} />
          <Arrow side="right" onClick={() => onStep(1)} />
        </>
      )}
      <button className="btn btn-icon absolute top-3 right-3" onClick={onClose} aria-label="Close the large image">
        <X size={20} aria-hidden />
      </button>
    </dialog>
  );
}

/** Loads nothing but a picture until it is started. */
function Player({ video }: { video: GameVideo }) {
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(!video.stream);
  if (!started) {
    return (
      <button className="group/play relative block size-full" onClick={() => setStarted(true)} aria-label={`Play ${video.name}`}>
        {video.poster && <img src={video.poster} alt="" className="size-full object-cover" />}
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-18 items-center justify-center rounded-full bg-primary/90 text-on-primary transition-colors group-hover/play:bg-primary-hover">
            <Play size={32} fill="currentColor" aria-hidden />
          </span>
        </span>
        <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-4 pt-8 pb-3 text-left font-semibold text-white">{video.name}</span>
      </button>
    );
  }
  if (!failed) return <Stream video={video} onFail={() => setFailed(true)} />;
  return (
    <div className="relative size-full">
      {video.preview ? (
        <video src={video.preview} autoPlay muted loop playsInline controls className="size-full" />
      ) : (
        video.poster && <img src={video.poster} alt="" className="size-full object-cover" />
      )}
      <p role="status" className="pointer-events-none absolute inset-x-0 top-0 bg-page/85 px-4 py-2 text-sm">
        {video.preview ? "The whole video did not load. This is Steam's short preview without sound." : "The video did not load."}
      </p>
    </div>
  );
}

/** Steam sends videos as HLS streams. Most desktop browsers need a library for that, which is loaded only here. */
function Stream({ video, onFail }: { video: GameVideo; onFail: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const fail = useRef(onFail);
  useEffect(() => {
    const element = ref.current!;
    let ended = false;
    let stop = () => {};
    const start = () => void element.play().catch(() => {});
    (async () => {
      const { default: Hls } = await import("hls.js");
      if (ended) return;
      if (Hls.isSupported()) {
        const hls = new Hls({ capLevelToPlayerSize: true });
        stop = () => hls.destroy();
        hls.on(Hls.Events.ERROR, (_, problem) => problem.fatal && fail.current());
        hls.on(Hls.Events.MANIFEST_PARSED, start);
        hls.loadSource(video.stream!);
        hls.attachMedia(element);
      } else if (element.canPlayType("application/vnd.apple.mpegurl")) {
        element.addEventListener("error", () => fail.current());
        element.src = video.stream!;
        start();
      } else fail.current();
    })().catch(() => !ended && fail.current());
    return () => {
      ended = true;
      stop();
    };
  }, [video.stream]);
  return <video ref={ref} poster={video.poster ?? undefined} controls playsInline className="size-full" aria-label={video.name} />;
}
