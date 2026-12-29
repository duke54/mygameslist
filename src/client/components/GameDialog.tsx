import { Actions, Facts, Low, TagChips, type ItemProps } from "./GameParts";
import { RecommendationPanel } from "./Recommended";
import { PriceTag } from "./PriceTag";
import { Art, Dialog } from "./ui";

type Props = Omit<ItemProps, "compact" | "selected" | "held" | "onSelect" | "onDetails"> & { onClose: () => void };

/** Everything known about one game, opened from the layouts that show only part of it. */
export function GameDialog({ onClose, ...props }: Props) {
  const { entry } = props;
  return (
    <Dialog title={entry.name} onClose={onClose}>
      <Art src={entry.header} name={entry.name} className="aspect-[460/215] w-full rounded-control" />
      <div className="mt-3 grid gap-3">
        <Facts entry={entry} />
        <RecommendationPanel entry={entry} onReply={props.onReply} />
        <TagChips {...props} limit={8} all />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <PriceTag game={entry} />
          <Low {...props} />
        </div>
        <Actions {...props} words />
      </div>
    </Dialog>
  );
}
