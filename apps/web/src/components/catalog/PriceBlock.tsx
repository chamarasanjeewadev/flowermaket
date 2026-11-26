import { formatRupees } from "@flowers/api/money";
import { cn } from "@flowers/ui/lib/utils";
import { useT } from "../../i18n/react";
import { SHOW_PRICES } from "../../lib/site";
import { SavingsBadge } from "./SavingsBadge";

/**
 * Price display: current price (with a "per stem" suffix for wholesale), an
 * optional struck-through compareAtPrice, and a savings badge.
 */
export function PriceBlock({
  price,
  compareAtPrice,
  priceMax = null,
  listingType,
  size = "md",
  className,
}: {
  price: number;
  compareAtPrice: number | null;
  /** Upper end of a price range; hides the compare-at/savings display. */
  priceMax?: number | null;
  listingType: "retail" | "wholesale";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { t } = useT();
  if (!SHOW_PRICES) return null;
  const isRange = priceMax != null && priceMax > price;
  const priceClass =
    size === "lg"
      ? "text-2xl font-bold"
      : size === "sm"
        ? "text-sm font-semibold"
        : "text-base font-semibold";

  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-1", className)}>
      <span className={cn("text-foreground", priceClass)}>
        {formatRupees(price)}
        {isRange && ` – ${formatRupees(priceMax)}`}
      </span>
      {listingType === "wholesale" && (
        <span className="text-xs text-muted-foreground">{t.catalog.perStem}</span>
      )}
      {!isRange && compareAtPrice !== null && compareAtPrice > price && (
        <span className="text-xs text-muted-foreground line-through">
          {formatRupees(compareAtPrice)}
        </span>
      )}
      {!isRange && <SavingsBadge price={price} compareAtPrice={compareAtPrice} />}
    </div>
  );
}
