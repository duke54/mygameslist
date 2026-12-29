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
  const ends = deal?.price?.discountEnds ? formatDate(deal.price.discountEnds) : null;
  const sum = total(entries);
  const onSale = entries.filter((e) => (e.price?.discount ?? 0) > 0).length;
  return (
    <section className="panel relative isolate overflow-hidden">
      {deal && (
        <>
          <Art src={deal.hero ?? deal.header} name="" className="absolute inset-0 -z-10 size-full" />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-page via-page/75 to-page/25" />
          <div className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-linear-to-t from-page/90 to-transparent" />
        </>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4 p-5 sm:min-h-[230px] sm:gap-y-8 sm:p-7">
        <div className="max-w-[640px]">
          <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">
            {onSale ? `${plural(onSale, "wishlist game")} on sale` : entries.length ? "No wishlist games on sale today" : "Wishlist"}
          </h1>
          <p className="mt-2 text-ink/90 sm:mt-3 sm:text-lg">
            {plural(entries.length, "game")} for {money(sum.final)} in total
            {sum.regular > sum.final && <>, which is {money(sum.regular - sum.final)} below the regular price</>}.
            {sum.unpriced > 0 && <span className="text-soft"> {plural(sum.unpriced, "game")} without a price not counted.</span>}
          </p>
        </div>
        {deal && (
          <div className="rounded-card border border-line bg-page/85 p-3 max-sm:w-full sm:p-4">
            <p className="text-sm text-soft">
              Best deal today{ends && <span className="sm:hidden">, until {ends}</span>}
            </p>
            <p className="mt-0.5 max-w-[300px] text-xl font-bold leading-snug">{deal.name}</p>
            <div className="mt-2 flex items-center justify-between gap-3 max-[359px]:flex-wrap sm:mt-3 sm:gap-5">
              <PriceTag game={deal} />
              <a href={storeUrl(deal.appid)} target="_blank" rel="noopener" className="btn btn-primary max-sm:px-3">
                <ShoppingCart size={18} aria-hidden />
                Store page
              </a>
            </div>
            {ends && <p className="mt-2 text-sm text-soft max-sm:hidden">Sale ends {ends}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
