import type { Metadata } from "next";
import { RecentStockAdjustments } from "@/components/admin/ultimos-ajustes";
import { getEcuadorDateKey } from "@/lib/operacion-admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { getInventoryStockOptions, getRecentStockAdjustments } from "@/lib/supabase/inventario-admin";
import { StockAdjustmentForm } from "./formulario-descuento";

export const metadata: Metadata = { title: "Descontar unidades" };

export default async function StockAdjustmentPage({ searchParams }: {
  searchParams: Promise<{ producto?: string }>;
}) {
  const [{ supabase }, params] = await Promise.all([requireAdmin("catalog.write"), searchParams]);
  const [inventory, adjustments] = await Promise.all([
    getInventoryStockOptions(supabase),
    getRecentStockAdjustments(supabase),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-2xl font-black text-dark-blue sm:text-[1.625rem]">Descontar unidades</h1>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <StockAdjustmentForm today={getEcuadorDateKey(new Date())} initialOptions={inventory.options}
          initialProductId={params.producto} available={inventory.available} />
        <RecentStockAdjustments items={adjustments} />
      </div>
    </div>
  );
}
