import type { Game } from "../../shared/types";

export function PriceTag({ game }: { game: Game }) {
  if (!game.price) {
    return <span className="text-soft">{game.isFree ? "Free" : game.comingSoon ? "Not released" : "No price"}</span>;
  }
  const { text, regularText, discount } = game.price;
  return (
    <span className="flex items-center justify-end gap-2">
      {discount > 0 && <span className="discount">-{discount}%</span>}
      <span className="leading-tight">
        {discount > 0 && (
          <s className="block text-sm text-soft">
            <span className="sr-only">Regular price </span>
            {regularText}
          </s>
        )}
        <span className="block text-lg font-bold">{text}</span>
      </span>
    </span>
  );
}
