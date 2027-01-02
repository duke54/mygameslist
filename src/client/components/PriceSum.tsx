import { percentOff } from "../../shared/money";

interface Props {
  /** The names of the three lines: the standard price, the price now, and the saving. */
  label: [string, string, string];
  regular: number;
  price: number;
  money: (amount: number) => string;
  /** For the top of a list: close lines, and the standard price struck through. */
  small?: boolean;
  className?: string;
}

/** Prices written one below the other, as a subtraction on paper: the amounts end at the same edge, with a line above the result. */
export function PriceSum({ label, regular, price, money, small = false, className = "" }: Props) {
  const saving = regular > price;
  return (
    <dl className={`grid grid-cols-[1fr_auto] gap-x-4 [&>dd]:text-right [&>*]:whitespace-nowrap ${small ? "text-sm leading-[1.35]" : "text-lg"} ${className}`}>
      <dt className="text-soft">{label[0]}</dt>
      <dd>{small && saving ? <s className="text-soft">{money(regular)}</s> : money(regular)}</dd>
      <dt>{label[1]}</dt>
      <dd className="font-bold">
        <span className="inline-block border-b-2 border-ink leading-tight">{money(price)}</span>
      </dd>
      <dt className={saving ? "font-semibold text-good" : "text-soft"}>
        {label[2]} ({percentOff(regular, price)}%)
      </dt>
      <dd className={saving ? "font-bold text-good" : "text-soft"}>{money(regular - price)}</dd>
    </dl>
  );
}
