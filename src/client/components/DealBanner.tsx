import { ShoppingCart } from "lucide-react";
import { formatDate } from "../lib/dates";
import { total, type Entry } from "../lib/games";
import { storeUrl } from "../lib/links";
import { Art, plural } from "./ui";
import { PriceTag } from "./PriceTag";

/** The strongest sale on the wishlist: a large discount on a well-reviewed game. */
export function bestDeal(entries: Entry[]): Entry | null {
  const score = (e: Entry) => (e.price?.discount ?? 0) * ((e.reviews?.percent ?? 50) / 100);
  return entries.reduce<Entry | null>(
    (best, e) => ((e.price?.discount ?? 0) > 0 && score(e) > (best ? score(best) : 0) ? e : best),
    null,
  );
}

export function DealBanner({ entries, money }: { entries: Entry[]; money: (amount: number) => string }) {
  const deal = bestDeal(entries);
  const sum = total(entries);
  const onSale = entries.filter((e) => (e.price?.discount ?? 0) > 0).length;
  return (
    <section className="relative isolate overflow-hidden border-b border-line bg-panel">
      {deal && (
        <>
          <Art src={deal.hero ?? deal.header} name="" className="absolute inset-0 -z-10 size-full" />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-page via-page/75 to-page/25" />
          <div className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-linear-to-t from-page/90 to-transparent" />
        </>
      )}
      <div className="page flex min-h-[300px] flex-wrap items-end justify-between gap-x-12 gap-y-8 py-8 lg:min-h-[360px]">
        <div className="max-w-[640px]">
          <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">
            {onSale ? `${plural(onSale, "wishlist game")} on sale` : "No wishlist games on sale today"}
          </h1>
          <p className="mt-3 text-lg text-ink/90">
            {plural(entries.length, "game")} for {money(sum.final)} in total
            {sum.regular > sum.final && <>, which is {money(sum.regular - sum.final)} below the regular price</>}.
            {sum.unpriced > 0 && <span className="text-soft"> {plural(sum.unpriced, "game")} without a price not counted.</span>}
          </p>
        </div>
        {deal && (
          <div className="rounded-card border border-line bg-page/85 p-4 max-sm:w-full">
            <p className="text-sm text-soft">Best deal today</p>
            <p className="mt-0.5 max-w-[300px] text-xl font-bold leading-snug">{deal.name}</p>
            <div className="mt-3 flex items-center justify-between gap-5">
              <PriceTag game={deal} />
              <a href={storeUrl(deal.appid)} target="_blank" rel="noopener" className="btn btn-primary">
                <ShoppingCart size={18} aria-hidden />
                Store page
              </a>
            </div>
            {deal.price?.discountEnds && (
              <p className="mt-2 text-sm text-soft">Sale ends {formatDate(deal.price.discountEnds)}</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
