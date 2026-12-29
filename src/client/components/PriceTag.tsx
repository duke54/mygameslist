import type { Game } from "../../shared/types";

/** `line` puts the regular price beside the current one instead of above it. */
export function PriceTag({ game, line = false }: { game: Game; line?: boolean }) {
  if (!game.price) {
    return <span className="text-soft">{game.isFree ? "Free" : game.comingSoon ? "Not released" : "No price"}</span>;
  }
  const { text, regularText, discount } = game.price;
  return (
    <span className="flex items-center justify-end gap-2 whitespace-nowrap">
      {discount > 0 && <span className="discount">-{discount}%</span>}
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
      {game.price.discount > 0 && <span className="discount text-xs">-{game.price.discount}%</span>}
      <span className="font-bold">{game.price.text}</span>
    </span>
  );
}
