import { useEffect, useRef, useState, type ReactNode } from "react";
import { Play } from "lucide-react";
import { openGame } from "../lib/gameWindow";
import { gameOf, parseRich, type Element, type Node } from "../lib/richText";

/** Text that Steam supplies with its own formatting: descriptions and news. */
export function RichText({ source, appid }: { source: string; appid: number }) {
  return (
    <div className="max-w-[75ch] whitespace-pre-line [overflow-wrap:anywhere] [&_li]:mt-1 [&_p]:mt-3 [&_p:first-child]:mt-0">
      {parseRich(source, appid).map((node, i) => (
        <Part key={i} node={node} />
      ))}
    </div>
  );
}

const inside = (node: Element) => node.children.map((child, i) => <Part key={i} node={child} />);

function Part({ node }: { node: Node }): ReactNode {
  if (typeof node === "string") return node;
  switch (node.tag) {
    case "p":
      // A paragraph can hold lists and pictures, which HTML does not allow in <p>.
      return <div className="mt-3 first:mt-0">{inside(node)}</div>;
    case "h":
      return <h4 className="mt-6 font-display text-lg leading-tight first:mt-0">{inside(node)}</h4>;
    case "b":
      return <strong>{inside(node)}</strong>;
    case "i":
      return <em>{inside(node)}</em>;
    case "u":
      return <u>{inside(node)}</u>;
    case "s":
      return <s>{inside(node)}</s>;
    case "ul":
      return <ul className="mt-2 list-disc pl-6 whitespace-normal">{inside(node)}</ul>;
    case "ol":
      return <ol className="mt-2 list-decimal pl-6 whitespace-normal">{inside(node)}</ol>;
    case "li":
      return <li>{inside(node)}</li>;
    case "quote":
      return <blockquote className="mt-3 border-l-4 border-line pl-4 text-soft">{inside(node)}</blockquote>;
    case "code":
      return <code className="rounded bg-raised px-1">{inside(node)}</code>;
    case "spoiler":
      return <Spoiler>{inside(node)}</Spoiler>;
    case "hr":
      return <hr className="my-4 border-line" />;
    case "table":
      return (
        <div className="mt-3 overflow-x-auto">
          <table className="text-sm whitespace-normal [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-line [&_th]:px-2 [&_th]:py-1">
            <tbody>{inside(node)}</tbody>
          </table>
        </div>
      );
    case "tr":
      return <tr>{inside(node)}</tr>;
    case "td":
      return <td>{inside(node)}</td>;
    case "th":
      return <th className="bg-raised text-left">{inside(node)}</th>;
    case "img":
      return <Picture src={node.url!} />;
    case "video":
      return <Clip node={node} />;
    case "youtube":
      return (
        <a className="btn my-3 whitespace-normal" href={node.url} target="_blank" rel="noopener noreferrer">
          <Play size={18} aria-hidden />
          Watch on YouTube
        </a>
      );
    case "link": {
      const game = gameOf(node.url!);
      return (
        <a
          className="text-link underline"
          href={node.url}
          target="_blank"
          rel="noopener noreferrer"
          title={game ? "Opens the game on this site" : new URL(node.url!).hostname}
          onClick={(e) => {
            // Links to other games on Steam stay on this site. Modified clicks still go to Steam.
            if (!game || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            openGame(game);
          }}
        >
          {inside(node)}
        </a>
      );
    }
  }
}

/** A table or list can show loose text around its parts as an error, so a failed picture leaves nothing behind. */
function Picture({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="my-3 block h-auto max-w-full rounded-control" onError={() => setFailed(true)} />;
}

/** A short film without sound, which plays while it can be seen. */
function Clip({ node }: { node: Element }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [still] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const film = ref.current;
    if (!film || still) return;
    const watch = new IntersectionObserver(([seen]) => {
      if (seen?.isIntersecting) film.play().catch(() => {});
      else film.pause();
    });
    watch.observe(film);
    return () => watch.disconnect();
  }, [still, failed]);
  if (failed) return node.poster ? <Picture src={node.poster} /> : null;
  return <video ref={ref} src={node.url} poster={node.poster} muted loop playsInline controls={still} preload="none" className="my-3 block h-auto max-w-full rounded-control" onError={() => setFailed(true)} />;
}

export function Spoiler({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return shown ? (
    <span className="rounded bg-raised px-1">{children}</span>
  ) : (
    <button className="rounded border border-line bg-raised px-2 py-1 text-sm text-link touch:min-h-11" onClick={() => setShown(true)}>
      Show spoiler
    </button>
  );
}
