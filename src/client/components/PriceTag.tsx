import type { CSSProperties } from "react";
import type { Game } from "../../shared/types";
import { discountStep } from "../lib/games";

/** A discount in one of five colours, so that the best ones stand out in a long list. */
export function Discount({ percent, className = "" }: { percent: number; className?: string }) {
  const step = discountStep(percent);
  return (
    <span className={`discount ${className}`} style={{ "--step": `var(--color-step-${step})`, "--on-step": `var(--color-on-step-${step})` } as CSSProperties}>
      -{percent}%
    </span>
  );
}

/** `line` puts the regular price beside the current one instead of above it. */
export function PriceTag({ game, line = false }: { game: Game; line?: boolean }) {
  if (!game.price) {
    return <span className="text-soft">{game.isFree ? "Free" : game.comingSoon ? "Not released" : "No price"}</span>;
  }
  const { text, regularText, discount } = game.price;
  return (
    <span className="flex items-center justify-end gap-2 whitespace-nowrap">
      {discount > 0 && <Discount percent={discount} />}
      <span className={line ? "flex items-baseline gap-1.5" : "leading-tight"}>
        {discount > 0 && (
          <s className={`text-sm text-soft ${line ? "" : "block"}`}>
            <span className="sr-only">Regular price </span>
            {regularText}
          </s>
        )}
        <span className={line ? "font-bold" : "block text-lg font-bold"}>{text}</span>
      </span>
    </span>
  );
}

/** The current price alone, with the discount when there is one. For the smallest layouts. */
export function ShortPrice({ game }: { game: Game }) {
  if (!game.price) return <span className="text-soft">{game.isFree ? "Free" : game.comingSoon ? "Not out" : "No price"}</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {game.price.discount > 0 && <Discount className="text-xs" percent={game.price.discount} />}
      <span className="font-bold">{game.price.text}</span>
    </span>
  );
}
