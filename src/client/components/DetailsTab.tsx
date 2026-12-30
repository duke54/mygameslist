import { useMemo, useState, type ReactNode } from "react";
import { Check, ExternalLink } from "lucide-react";
import type { Game, GameDetails } from "../../shared/types";
import { api } from "../lib/api";
import type { Entry } from "../lib/games";
import { openGame } from "../lib/gameWindow";
import { useLoaded } from "../lib/useLoaded";
import { PriceTag } from "./PriceTag";
import { Art, Failed, plural } from "./ui";

/** Add-ons and achievements shown before a button asks for the rest. */
const FIRST = 12;
const DECK = { verified: "Verified by Steam", playable: "Playable, with some limits", unsupported: "Not supported" };

/** The facts at the lower end of a Steam page. */
export function DetailsTab({ entry, details, onSteam }: { entry: Entry; details: GameDetails; onSteam: () => void }) {
  const { store, editions, languages, rating } = details;
  const others = details.baseGame ? [details.baseGame] : [];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      {others.length > 0 && (
        <Part title="Needs the base game">
          <Games ids={others} />
        </Part>
      )}
      {editions.length > 1 && (
        <Part title="Editions">
          <ul className="grid gap-1.5">
            {editions.map((e, i) => (
              <li key={i} className="flex min-h-12 items-center gap-3 rounded-control border border-line bg-raised/50 px-3 py-1.5">
                <span className="min-w-0 flex-1 font-semibold break-words">{e.name}</span>
                {e.discount > 0 && <span className="discount">-{e.discount}%</span>}
                <span className="text-right leading-tight">
                  {e.regularText && (
                    <s className="block text-sm text-soft">
                      <span className="sr-only">Standard price </span>
                      {e.regularText}
                    </s>
                  )}
                  <strong>{e.text}</strong>
                </span>
              </li>
            ))}
          </ul>
          <button className="btn mt-2" onClick={onSteam}>
            <ExternalLink size={18} aria-hidden />
            Choose an edition on Steam
          </button>
        </Part>
      )}
      {store && store.dlc.length > 0 && (
        <Part title={`Add-ons (${store.dlc.length.toLocaleString("en")})`}>
          <Games ids={store.dlc} />
        </Part>
      )}
      <Achievements appid={entry.appid} />
      {store && store.requirements.length > 0 && (
        <Part title="System requirements">
          {store.requirements.map((r) => (
            <div key={r.system} className="mt-3 first:mt-0">
              {store.requirements.length > 1 && <h4 className="mb-1.5 font-body font-semibold">{r.system}</h4>}
              <div className="grid gap-3 md:grid-cols-2">
                <Needs title="Minimum" text={r.minimum} />
                <Needs title="Recommended" text={r.recommended} />
              </div>
            </div>
          ))}
        </Part>
      )}
      {(details.features.length > 0 || details.deck) && (
        <Part title="Features">
          <ul className="flex flex-wrap gap-1.5">
            {details.features.map((f) => (
              <li key={f} className="chip text-ink">
                {f}
              </li>
            ))}
          </ul>
          {details.deck && (
            <p className="mt-3">
              <span className="text-soft">Steam Deck:</span> {DECK[details.deck]}
            </p>
          )}
        </Part>
      )}
      {languages.length > 0 && (
        <Part title={`Languages (${languages.length})`}>
          <div className="max-h-[340px] overflow-auto rounded-control border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-raised">
                <tr>
                  {["Language", "Texts", "Speech", "Subtitles"].map((t) => (
                    <th key={t} scope="col" className="px-3 py-2 not-first:text-center first:text-left">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {languages.map((l) => (
                  <tr key={l.name} className="border-t border-line">
                    <th scope="row" className="px-3 py-1.5 text-left font-medium">
                      {l.name}
                    </th>
                    {[l.interface, l.audio, l.subtitles].map((has, i) => (
                      <td key={i} className="px-3 py-1.5 text-center">
                        {has ? <Check size={16} className="inline text-good" aria-label="Yes" /> : <span className="sr-only">No</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Part>
      )}
      {(rating || store?.mature) && (
        <Part title="Age rating">
          {rating && (
            <p>
              <strong>
                {rating.agency} {rating.name}
              </strong>
              {rating.reasons.length > 0 && <span className="text-soft">: {rating.reasons.join(", ")}</span>}
            </p>
          )}
          {store?.mature && (
            <blockquote className="mt-2 border-l-4 border-line pl-4 whitespace-pre-line">
              {store.mature}
              <footer className="mt-1 text-sm text-soft">The developer about the content</footer>
            </blockquote>
          )}
        </Part>
      )}
      {store && (store.press || store.metacritic) && (
        <Part title="Press reviews">
          {store.metacritic && (
            <p>
              <Out url={store.metacritic.url}>Metacritic: {store.metacritic.score} of 100</Out>
            </p>
          )}
          {store.press && <p className="mt-2 whitespace-pre-line [overflow-wrap:anywhere]">{store.press}</p>}
          {store.press && <p className="mt-1 text-sm text-soft">Quotes chosen by the developer</p>}
        </Part>
      )}
      {(details.links.length > 0 || store?.website) && (
        <Part title="Links">
          <p className="flex flex-wrap gap-x-5">
            {store?.website && <Out url={store.website}>Website</Out>}
            {details.links.map((l) => (
              <Out key={l.url} url={l.url}>
                {l.name}
              </Out>
            ))}
          </p>
        </Part>
      )}
      {!store && (
        <div className="rounded-control border border-line p-3">
          <p>Steam's store did not supply the system requirements, add-ons and press reviews this time.</p>
          <button className="btn mt-3" onClick={onSteam}>
            <ExternalLink size={18} aria-hidden />
            See them on Steam
          </button>
        </div>
      )}
      <p className="border-t border-line pt-4 text-sm whitespace-pre-line text-soft [overflow-wrap:anywhere]">
        {store?.legal && `${store.legal}\n\n`}
        Descriptions, images and videos come from Steam and belong to the publishers of the game.
      </p>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 text-xl">{title}</h3>
      {children}
    </section>
  );
}

function Out({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-link underline">
      {children}
      <ExternalLink size={14} aria-hidden />
    </a>
  );
}

/** Lines such as "Memory: 8 GB RAM", with the names set apart. */
function Needs({ title, text }: { title: string; text: string }) {
  if (!text) return null;
  return (
    <div className="rounded-control border border-line bg-raised/40 p-3">
      <h5 className="font-body text-sm font-semibold text-soft">{title}</h5>
      <ul className="mt-1.5 grid gap-1 text-sm">
        {text.split("\n").flatMap((line, i) => {
          const [, name, value] = /^([^:]{2,30}):\s*(.*)$/.exec(line) ?? [];
          if (name && !value) return [];
          return (
            <li key={i} className="[overflow-wrap:anywhere]">
              {name ? (
                <>
                  <span className="text-soft">{name}:</span> {value}
                </>
              ) : (
                line
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Other games, which open in this window. */
function Games({ ids }: { ids: number[] }) {
  const [limit, setLimit] = useState(FIRST);
  const parts = useMemo(() => Array.from({ length: Math.ceil(Math.min(limit, ids.length) / FIRST) }, (_, i) => ids.slice(i * FIRST, (i + 1) * FIRST)), [ids, limit]);
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
        {parts.map((part) => (
          <GameRows key={part[0]} ids={part} />
        ))}
      </ul>
      {limit < ids.length && (
        <button className="btn mt-2 w-full" onClick={() => setLimit(limit + FIRST)}>
          Show more
        </button>
      )}
    </>
  );
}

function GameRows({ ids }: { ids: number[] }) {
  const { data, error, retry } = useLoaded(async () => {
    const found: Game[] = [];
    await api.games(ids, (games) => found.push(...games));
    const order = new Map(ids.map((id, i) => [id, i]));
    return found.sort((a, b) => order.get(a.appid)! - order.get(b.appid)!);
  });
  if (error) {
    return (
      <li>
        <Failed error={error} retry={retry} />
      </li>
    );
  }
  if (!data) return ids.map((id) => <li key={id} className="h-[58px] animate-pulse rounded-control bg-raised/50" />);
  if (data.length === 0) return <li className="text-soft">Steam does not sell this in the country of this account.</li>;
  return data.map((game) => (
    <li key={game.appid}>
      <button className="flex w-full items-center gap-3 rounded-control border border-line bg-raised/50 p-1.5 pr-3 text-left hover:border-link" onClick={() => openGame(game.appid)}>
        <Art src={game.header} name="" className="aspect-[460/215] w-[92px] shrink-0 rounded-control" />
        <span className="line-clamp-3 min-w-0 flex-1 font-semibold break-words">{game.name}</span>
        <PriceTag game={game} />
      </button>
    </li>
  ));
}

function Achievements({ appid }: { appid: number }) {
  const { data, error, retry } = useLoaded(() => api.achievements(appid));
  const [all, setAll] = useState(false);
  if (data?.length === 0) return null;
  return (
    <Part title={data ? `Achievements (${data.length})` : "Achievements"}>
      {error ? (
        <Failed error={error} retry={retry} />
      ) : !data ? (
        <p role="status" className="text-soft">
          Loading achievements…
        </p>
      ) : (
        <>
          <ul className="grid gap-1.5 md:grid-cols-2">
            {(all ? data : data.slice(0, FIRST)).map((a, i) => (
              <Achievement key={i} achievement={a} />
            ))}
          </ul>
          {data.length > FIRST && (
            <button className="btn mt-2 w-full" onClick={() => setAll(!all)} aria-expanded={all}>
              {all ? "Show fewer" : `Show all ${plural(data.length, "achievement")}`}
            </button>
          )}
        </>
      )}
    </Part>
  );
}

/** Hidden achievements can give the story away, so they are shown only on request. */
function Achievement({ achievement: a }: { achievement: Awaited<ReturnType<typeof api.achievements>>[number] }) {
  const [shown, setShown] = useState(!a.hidden);
  return (
    <li className="flex items-center gap-3 rounded-control border border-line bg-raised/40 p-2">
      <Art src={shown ? a.icon : null} name="" className="size-12 shrink-0 rounded-control" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{shown ? a.name : "Hidden achievement"}</p>
        {shown ? (
          <p className="text-sm break-words text-soft">{a.text}</p>
        ) : (
          <button className="text-sm font-semibold text-link underline touch:min-h-11" onClick={() => setShown(true)}>
            Show it
          </button>
        )}
      </div>
      <span className="shrink-0 text-sm text-soft" title="Share of players who have it">
        {a.percent.toLocaleString("en", { maximumFractionDigits: 1 })}%
      </span>
    </li>
  );
}
