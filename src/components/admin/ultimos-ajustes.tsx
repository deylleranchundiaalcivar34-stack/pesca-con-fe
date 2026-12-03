import { History } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RecentStockAdjustment } from "@/lib/ajustes-stock";
import { getEcuadorDateKey } from "@/lib/operacion-admin";

const registeredDate = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Guayaquil",
});
const stockDate = new Intl.DateTimeFormat("es-EC", { dateStyle: "short", timeZone: "UTC" });

export function RecentStockAdjustments({ items }: { items: RecentStockAdjustment[] | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-dark-blue">
          <History className="size-4 text-brand-blue" aria-hidden="true" /> Últimos ajustes
        </CardTitle>
      </CardHeader>
      <CardContent>
        {items?.length ? (
          <ul className="divide-y divide-border">
            {items.map((item) => {
              const registeredAt = new Date(item.registrado_en);
              const earlierDate = item.fecha_salida && item.fecha_salida !== getEcuadorDateKey(registeredAt);
              return (
                <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 wrap-anywhere">
                    <Link className="text-sm font-semibold text-dark-blue hover:underline" href={`/admin/productos/${item.producto_id}/historial`}>{item.producto}</Link>
                    {item.variante ? <p className="text-xs text-muted-foreground">{item.variante}</p> : null}
                    <p className="mt-1 text-xs text-muted-foreground">
                      <time dateTime={item.registrado_en}>{registeredDate.format(registeredAt)}</time>
                      {earlierDate ? <> · Salida {stockDate.format(new Date(`${item.fecha_salida}T00:00:00Z`))}</> : null}
                    </p>
                  </div>
                  <div className="text-right text-xs tabular-nums text-muted-foreground">
                    <p className="font-semibold text-dark-blue">−{item.stock_anterior - item.stock_nuevo} uds.</p>
                    <p aria-label={`Stock de ${item.stock_anterior} a ${item.stock_nuevo}`}>{item.stock_anterior} → {item.stock_nuevo}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-lg bg-secondary/60 px-3 py-3 text-sm text-muted-foreground">
            {items ? "Aún no hay descuentos registrados." : "El historial de ajustes todavía no está disponible."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
