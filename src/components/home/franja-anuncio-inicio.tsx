import { BadgePercent, Sparkles } from "lucide-react";
import { promotionPercentage, type PromotionEvent } from "@/lib/promociones";
import { formatCurrency } from "@/lib/utilidades";

/** Franja informativa del inicio; no contiene enlaces ni acciones. */
export function HomeAnnouncementStrip({ event }: { event: PromotionEvent }) {
  const percentage = promotionPercentage(event);
  const condition = event.firstPurchaseOnly ? "en tu primera compra" : `· ${event.name}`;
  const minimum = event.minimumSubtotal > 0 ? ` · mínimo ${formatCurrency(event.minimumSubtotal)}` : "";
  const promotionLabel = `${percentage} % de descuento ${condition}${minimum}.`;

  return (
    <div className="h-10 sm:h-11">
      <aside
        data-home-announcement-strip
        className="fixed inset-x-0 top-16 z-[39] overflow-hidden border-y border-dark-blue/15 bg-gold text-dark-blue shadow-[0_3px_10px_rgb(5_44_101_/_0.12)]"
        aria-label={promotionLabel}
      >
        <div className="mx-auto flex h-10 max-w-[96rem] items-center gap-2 px-3 sm:h-11 sm:gap-4 sm:px-6 lg:px-8">
          <BadgePercent className="size-4 shrink-0 text-dark-blue sm:size-5" aria-hidden="true" />

          <div className="relative h-5 min-w-0 flex-1 overflow-hidden" aria-hidden="true">
            <p className="home-announcement-message home-announcement-message-primary">
              <span className="text-dark-blue">{percentage}%</span>
              <span className="sm:hidden">{condition}{minimum}</span>
              <span className="hidden sm:inline">de descuento {condition}{minimum}</span>
            </p>
            <p className="home-announcement-message home-announcement-message-secondary">
              <span className="text-dark-blue">Próximamente:</span>
              <span className="sm:hidden">más sorpresas</span>
              <span className="hidden sm:inline">más sorpresas para nuestra comunidad</span>
            </p>
          </div>

          <Sparkles className="size-4 shrink-0 text-dark-blue sm:size-5" aria-hidden="true" />
        </div>
      </aside>
    </div>
  );
}
