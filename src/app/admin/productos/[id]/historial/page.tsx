import type { Metadata } from "next";
import Link from "next/link";
import { Minus } from "lucide-react";
import { notFound } from "next/navigation";
import { AdminPagination } from "@/components/admin/paginador-admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getProductTotalStock } from "@/lib/opciones-producto";
import { readAdminPage } from "@/lib/paginacion-admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { getAdminProductSummaries } from "@/lib/supabase/data";
import { getStockHistory } from "@/lib/supabase/inventario-admin";
import { STOCK_PAYMENT_LABELS, type StockMovement } from "@/lib/ajustes-stock";

export const metadata: Metadata = { title: "Historial de stock" };

const movementLabels: Record<StockMovement["motivo"], string> = {
  saldo_inicial: "Saldo al activar el historial",
  stock_inicial: "Stock inicial",
  cambio_stock: "Cambio de stock",
  descuento_unidades: "Descuento de unidades",
};
const dateTime = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil" });
const day = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeZone: "UTC" });

export default async function ProductStockHistoryPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string | string[] }>;
}) {
  const [route, query, { supabase }] = await Promise.all([params, searchParams, requireAdmin("catalog.write")]);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(route.id)) notFound();
  const [[product], history] = await Promise.all([
    getAdminProductSummaries({ id: route.id, supabase }),
    getStockHistory(supabase, route.id, readAdminPage(query.pagina)),
  ]);
  if (!product) notFound();
  const currentStock = getProductTotalStock(product);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-dark-blue sm:text-[1.625rem]">Historial de stock</h1>
          <p className="mt-1 text-sm text-muted-foreground">{product.name} · {product.sku}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">Stock actual · {currentStock}</Badge>
          {product.isActive ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/productos/descontar?producto=${product.id}`}><Minus aria-hidden="true" />Descontar unidades</Link>
            </Button>
          ) : null}
        </div>
      </header>
      <Card>
        <CardHeader><CardTitle>Movimientos</CardTitle></CardHeader>
        <CardContent>
          {!history.items.length ? (
            <p className="text-sm text-muted-foreground">{history.available ? "Todavía no hay movimientos para mostrar." : "El historial de stock todavía no está habilitado."}</p>
          ) : null}
          <ul className="divide-y divide-border">
            {history.items.map((movement) => {
              const difference = movement.stock_anterior === null ? null : movement.stock_nuevo - movement.stock_anterior;
              return (
                <li key={movement.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0 wrap-anywhere">
                    <p className="font-semibold text-dark-blue">{movementLabels[movement.motivo]}</p>
                    <p>{[movement.variante, movement.sku].filter(Boolean).join(" · ") || "Producto base"}</p>
                    {movement.fecha_salida ? <p className="text-xs text-muted-foreground">
                      Salida del {day.format(new Date(movement.fecha_salida))}
                      {movement.metodo_pago ? ` · ${STOCK_PAYMENT_LABELS[movement.metodo_pago]}` : ""}
                    </p> : null}
                  </div>
                  <div className="space-y-1">
                    <p className="font-medium text-dark-blue">
                      {difference === null ? `${movement.stock_nuevo} unidades` : `${movement.stock_anterior} → ${movement.stock_nuevo} unidades (${difference > 0 ? "+" : ""}${difference})`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      <time dateTime={movement.registrado_en}>{dateTime.format(new Date(movement.registrado_en))}</time>
                      {movement.administrador ? ` · ${movement.administrador}` : ""}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <AdminPagination label="movimientos de stock" {...history}
            hrefForPage={(page) => `/admin/productos/${product.id}/historial${page > 1 ? `?pagina=${page}` : ""}`} />
        </CardContent>
      </Card>
    </div>
  );
}
