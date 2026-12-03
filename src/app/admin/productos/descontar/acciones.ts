"use server";

import { revalidatePath, updateTag } from "next/cache";
import { getEcuadorDateKey } from "@/lib/operacion-admin";
import { readStockAdjustment, type StockAdjustment, type StockAdjustmentResult } from "@/lib/ajustes-stock";
import { reportServerError } from "@/lib/safe-server-error";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { isInventoryMigrationMissing } from "@/lib/supabase/inventario-admin";

type AdjustmentResponse = { error: string } | { stock: StockAdjustmentResult };

export async function discountStock(input: StockAdjustment): Promise<AdjustmentResponse> {
  const { supabase } = await requireAdmin("catalog.write");
  const payload = readStockAdjustment(input, getEcuadorDateKey(new Date()));
  if (!payload) return { error: "Revisa el producto, la cantidad y la fecha." };

  const { data, error } = await supabase.rpc("descontar_unidades_inventario", {
    solicitud_input: payload.solicitud_id,
    producto_input: payload.producto_id,
    variante_input: payload.variante_id,
    cantidad_input: payload.cantidad,
    fecha_input: payload.fecha_salida,
    metodo_input: payload.metodo_pago,
  });
  if (isInventoryMigrationMissing(error)) return { error: "El descuento de unidades aún está pendiente de habilitar en la base de datos." };
  if (error?.code === "P0001") return { error: error.message };
  if (error) {
    reportServerError("No se pudo descontar stock", error);
    return { error: "No pudimos confirmar el ajuste. Puedes reintentarlo con los mismos datos." };
  }

  updateTag("products");
  revalidatePath("/");
  revalidatePath("/productos");
  revalidatePath("/productos/[...slug]", "page");
  revalidatePath("/producto/[slug]", "page");
  revalidatePath("/admin");
  revalidatePath("/admin/productos");
  revalidatePath("/admin/productos/descontar");
  revalidatePath("/admin/productos/[id]/historial", "page");
  revalidatePath("/admin/inventario");
  return { stock: data as StockAdjustmentResult };
}
