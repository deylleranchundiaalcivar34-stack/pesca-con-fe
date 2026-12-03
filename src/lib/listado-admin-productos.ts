import type { AdminProductSummary } from "@/types/producto";
import { isLowStock } from "@/lib/operacion-admin";
import { getProductTotalStock } from "@/lib/opciones-producto";
import { adminNameCollator, normalizeAdminSearch } from "@/lib/paginacion-admin";
import { getProductPricingSummary } from "@/lib/precios-producto";

export const PRODUCT_SORT_OPTIONS = {
  "nombre-asc": "Nombre A–Z",
  "nombre-desc": "Nombre Z–A",
  marca: "Por marca",
  "precio-asc": "Menor precio",
  "precio-desc": "Mayor precio",
  "stock-asc": "Menor stock",
  "stock-desc": "Mayor stock",
} as const;

export type AdminProductSort = keyof typeof PRODUCT_SORT_OPTIONS;

export function getAdminProductList(products: AdminProductSummary[], filters: {
  search: string;
  category: string;
  brand: string;
  state: string;
  stock: string;
  sort: AdminProductSort;
}) {
  const query = normalizeAdminSearch(filters.search);
  const filtered = products.map((product) => ({ product, stock: getProductTotalStock(product) })).filter(({ product, stock }) =>
    (!query || normalizeAdminSearch(`${product.name} ${product.sku} ${product.brand}`).includes(query)) &&
    (filters.category === "all" || product.categorySlug === filters.category) &&
    (filters.brand === "all" || product.brand === filters.brand) &&
    (filters.state === "all" || product.isActive === (filters.state === "active")) &&
    (filters.stock === "all" ||
      (filters.stock === "out" && stock === 0) ||
      (filters.stock === "low" && isLowStock(stock)) ||
      (filters.stock === "available" && stock > 0)),
  );

  const priceSort = filters.sort === "precio-asc" || filters.sort === "precio-desc";
  const direction = filters.sort.endsWith("-desc") ? -1 : 1;
  return filtered.map((entry) => ({ ...entry, price: priceSort ? getProductPricingSummary(entry.product).minimumEffectivePrice : 0 }))
    .sort((first, second) => {
      const left = first.product;
      const right = second.product;
      if (priceSort && first.price !== second.price) return (first.price - second.price) * direction;
      if (filters.sort.startsWith("stock-") && first.stock !== second.stock) return (first.stock - second.stock) * direction;
      if (filters.sort === "marca") {
        const difference = adminNameCollator.compare(left.brand, right.brand);
        if (difference) return difference;
      }
      const nameOrder = adminNameCollator.compare(left.name, right.name);
      return (filters.sort === "nombre-desc" ? -nameOrder : nameOrder) || adminNameCollator.compare(left.sku, right.sku) || left.id.localeCompare(right.id);
    })
    .map(({ product }) => product);
}
