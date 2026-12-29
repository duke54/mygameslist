import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import type { FoundGame } from "../../shared/types";
import { api, explain } from "../lib/api";
import { Art } from "./ui";

/** Finds any game on Steam by name, whether or not it is on the wishlist. */
export function GameSearch({ label, taken, onPick }: { label: string; taken: number[]; onPick: (game: FoundGame) => void }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ text: string; games: FoundGame[]; error?: string } | null>(null);
  const wanted = text.trim();

  useEffect(() => {
    if (wanted.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      api.search(wanted).then(
        (games) => current && setFound({ text: wanted, games }),
        (e) => current && setFound({ text: wanted, games: [], error: explain(e) }),
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [wanted]);

  const pick = (game: FoundGame) => {
    onPick(game);
    setText("");
  };
  const games = found?.games.filter((g) => !taken.includes(g.appid)) ?? [];
  return (
    <div>
      <label className="label" htmlFor="game-search">
        {label}
      </label>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-3.5 text-soft" aria-hidden />
        <input
          id="game-search"
          type="search"
          autoComplete="off"
          className="field pl-10"
          placeholder="Game name"
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // The surrounding form must not be sent by a search.
            if (found?.text === wanted && games[0]) pick(games[0]);
          }}
        />
      </div>
      {wanted.length >= 2 && (
        <div className="mt-2" aria-live="polite">
          {found?.text !== wanted ? (
            <p className="text-sm text-soft">Searching Steam…</p>
          ) : games.length === 0 ? (
            <p className="text-sm text-soft">{found.error ?? "No other games were found with this name."}</p>
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] max-h-[40dvh] gap-1 overflow-y-auto">
              {games.map((game) => (
                <li key={game.appid}>
                  <button type="button" className="flex min-h-12 w-full items-center gap-3 rounded-control border border-line bg-raised p-1.5 pr-3 text-left hover:border-link" onClick={() => pick(game)}>
                    <Art src={game.header} name="" className="aspect-[460/215] w-[76px] shrink-0 rounded-control" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{game.name}</span>
                    <Plus size={18} className="shrink-0 text-link" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
