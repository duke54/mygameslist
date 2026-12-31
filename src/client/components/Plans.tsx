import type { ReactNode } from "react";
import { X } from "lucide-react";
import { ASK_ANSWERS, type Ask, type AskAnswer, type Friend } from "../../shared/types";
import { formatDate } from "../lib/dates";
import { openGame } from "../lib/gameWindow";
import { ANSWER_TEXT } from "../lib/intentions";
import type { Library } from "../lib/useLibrary";
import { Picture } from "./Person";
import { PriceTag } from "./PriceTag";
import { Art } from "./ui";

/** What the buttons under a question say. */
const REPLIES: Record<AskAnswer, string> = { yes: "Confirm", later: "Later", no: "Decline", owned: "Already in the library" };

/** Games to get together: the questions of friends, and the answers to questions asked. Shows nothing without either. */
export function Plans({ library }: { library: Library }) {
  const { asks, friends, actions } = library;
  const names = new Map(friends.map((f) => [f.id, f]));
  const known = (list: Ask[]) => list.flatMap((ask) => (names.has(ask.friend) ? [{ ask, friend: names.get(ask.friend)! }] : []));
  const received = known(asks.received).sort((a, b) => Number(a.ask.answer !== null) - Number(b.ask.answer !== null) || b.ask.at - a.ask.at);
  const sent = known(asks.sent);
  if (received.length + sent.length === 0) return null;
  return (
    <section aria-labelledby="plans" className="mt-6">
      <h2 id="plans" className="text-xl">
        Games to get together
      </h2>
      {received.length > 0 && (
        <>
          <p className="mt-1 text-soft">Friends ask who would get these games at the same time. The answer is sent to them at once and can be changed.</p>
          <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
            {received.map(({ ask, friend }) => (
              <Question key={`${friend.id} ${ask.appid}`} ask={ask} friend={friend} library={library} words="asks">
                <div role="group" aria-label={`Answer to ${friend.name}`} className="flex flex-wrap gap-1.5 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
                  {ASK_ANSWERS.map((answer) => (
                    <button key={answer} className={`btn btn-small ${ask.answer === answer ? "border-primary bg-tint text-on-tint" : ""}`} aria-pressed={ask.answer === answer} onClick={() => void actions.answerAsk(ask.appid, friend.id, answer)}>
                      {REPLIES[answer]}
                    </button>
                  ))}
                </div>
              </Question>
            ))}
          </ul>
        </>
      )}
      {sent.length > 0 && (
        <>
          <h3 className="mt-5 text-lg">Friends who were asked</h3>
          <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
            {sent.map(({ ask, friend }) => (
              <Question key={`${friend.id} ${ask.appid}`} ask={ask} friend={friend} library={library} words="was asked">
                <span className={ask.answer === "yes" || ask.answer === "owned" ? "font-semibold text-good" : "text-soft"}>{ask.answer ? ANSWER_TEXT[ask.answer] : "No answer yet"}</span>
                <button className="btn btn-quiet btn-icon btn-small" aria-label={`Withdraw the question to ${friend.name}`} title="Withdraw the question" onClick={() => void actions.withdrawAsk(ask.appid, friend.id)}>
                  <X size={16} aria-hidden />
                </button>
              </Question>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Question({ ask, friend, library, words, children }: { ask: Ask; friend: Friend; library: Library; words: string; children: ReactNode }) {
  const game = library.entries.get(ask.appid);
  const name = game?.name ?? (library.loading ? "Loading…" : `Game ${ask.appid}`);
  return (
    <li className="panel flex flex-wrap items-center gap-x-4 gap-y-2.5 p-2.5 pr-3">
      <button className="group flex min-w-0 flex-1 basis-72 items-center gap-3 text-left" onClick={() => openGame(ask.appid)}>
        <Art src={game?.header ?? null} name="" className="aspect-[460/215] w-[92px] shrink-0 rounded-control" />
        <span className="min-w-0">
          <span className="block truncate font-semibold group-hover:text-link group-hover:underline">{name}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-sm text-soft">
            <Picture person={friend} size={20} />
            <span className="truncate">
              {friend.name} {words}, {formatDate(ask.at)}
            </span>
          </span>
          {ask.note && <span className="mt-0.5 block text-sm break-words">"{ask.note}"</span>}
        </span>
      </button>
      {game && <PriceTag game={game} />}
      <div className="flex items-center gap-2 max-sm:w-full">{children}</div>
    </li>
  );
}
