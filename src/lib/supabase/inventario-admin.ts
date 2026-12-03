import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { ADMIN_PAGE_SIZE, getAdminPage } from "@/lib/paginacion-admin";
import { getProductBaseOptionName, isCurricanProduct } from "@/lib/opciones-producto";
import type { RecentStockAdjustment, StockMovement, StockOption } from "@/lib/ajustes-stock";
import type { AdminProductSummary } from "@/types/producto";
import { getAdminProductSummaries } from "./data";
import { readAllRows } from "./consultas-paginadas";

export function isInventoryMigrationMissing(error: { code?: string } | null) {
  return error?.code === "PGRST202" || error?.code === "42883";
}

export function getProductStockOptions(product: AdminProductSummary): StockOption[] {
  const variants = product.variants.filter((variant) => variant.isActive);
  const base: StockOption = {
    producto_id: product.id, variante_id: null, producto: product.name,
    variante: isCurricanProduct(product) ? getProductBaseOptionName(product) : null,
    sku: product.sku, stock: product.stock, disponible: product.stock, imagen: product.mainImage,
  };
  const options = variants.map((variant) => ({
    producto_id: product.id, variante_id: variant.id, producto: product.name, variante: variant.name,
    sku: variant.sku || null, stock: variant.stock, disponible: variant.stock, imagen: product.mainImage,
  }));
  return !variants.length || isCurricanProduct(product) ? [base, ...options] : options;
}

export async function getInventoryStockOptions(supabase: SupabaseClient, { alertsOnly = false } = {}) {
  let migrationMissing = false;
  const options = await readAllRows<StockOption>(async (from, to) => {
    const query = supabase.rpc("listar_existencias_inventario", {}, { get: true });
    if (alertsOnly) {
      query.select("producto_id,variante_id,producto,variante,sku,stock,disponible").gte("stock", 0).lte("stock", 2);
    }
    const result = await query.order("producto_id").order("variante_id").range(from, to);
    if (isInventoryMigrationMissing(result.error)) {
      migrationMissing = true;
      return { data: [], error: null };
    }
    return { data: Array.isArray(result.data) ? result.data as StockOption[] : [], error: result.error };
  });
  if (!migrationMissing) return { options, available: true };

  const products = await getAdminProductSummaries({ includeImage: !alertsOnly, supabase });
  const fallback = products.filter((product) => product.isActive).flatMap(getProductStockOptions);
  return { options: alertsOnly ? fallback.filter((option) => option.stock >= 0 && option.stock <= 2) : fallback, available: false };
}

export async function getStockHistory(supabase: SupabaseClient, productId: string, page: number) {
  const query = (from: number, to: number, count?: "exact") => supabase
    .rpc("historial_stock_producto", { producto_input: productId }, { get: true, count })
    .order("registrado_en", { ascending: false }).order("id", { ascending: false }).range(from, to);
  const first = await query(0, ADMIN_PAGE_SIZE - 1, "exact");
  const pagination = getAdminPage(first.count ?? 0, page);
  const result = !first.error && pagination.offset ? await query(pagination.offset, pagination.last - 1) : first;
  if (result.error && !isInventoryMigrationMissing(result.error)) throw new Error(result.error.message);
  return { ...pagination, items: Array.isArray(result.data) ? result.data as StockMovement[] : [], available: !result.error };
}

export async function getRecentStockAdjustments(supabase: SupabaseClient): Promise<RecentStockAdjustment[] | null> {
  const { data, error } = await supabase.rpc("ultimos_ajustes_stock", {}, { get: true });
  if (error) return null;
  return (data ?? []) as RecentStockAdjustment[];
}
