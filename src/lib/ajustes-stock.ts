export const MAX_STOCK_ADJUSTMENT = 999999;

export const STOCK_PAYMENT_LABELS = {
  transferencia: "Transferencia",
  datafast: "Datafast",
  efectivo: "Efectivo",
  otro: "Otro",
} as const;

export type StockPayment = keyof typeof STOCK_PAYMENT_LABELS;

export type StockOption = {
  producto_id: string;
  variante_id: string | null;
  producto: string;
  variante: string | null;
  sku: string | null;
  stock: number;
  disponible: number;
  imagen?: string | null;
};

export type StockAdjustment = Pick<StockOption, "producto_id" | "variante_id"> & {
  solicitud_id: string;
  cantidad: number;
  fecha_salida: string;
  metodo_pago: StockPayment | null;
};

export type StockAdjustmentResult = Pick<StockOption, "stock" | "disponible">;

export type StockMovement = {
  id: number;
  variante: string | null;
  sku: string | null;
  stock_anterior: number | null;
  stock_nuevo: number;
  motivo: "saldo_inicial" | "stock_inicial" | "cambio_stock" | "descuento_unidades";
  fecha_salida: string | null;
  metodo_pago: StockPayment | null;
  registrado_en: string;
  administrador: string | null;
};

export type RecentStockAdjustment = Pick<StockMovement, "id" | "variante" | "stock_nuevo" | "registrado_en" | "fecha_salida"> & {
  producto_id: string;
  producto: string;
  stock_anterior: number;
};

export function stockOptionKey(option: Pick<StockOption, "producto_id" | "variante_id">) {
  return `${option.producto_id}/${option.variante_id ?? "base"}`;
}

export function isStockAdjustmentDate(value: unknown, today: string): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000") || value > today) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

function isStockPayment(value: unknown): value is StockPayment {
  return typeof value === "string" && Object.hasOwn(STOCK_PAYMENT_LABELS, value);
}

export function readStockAdjustment(value: unknown, today: string): StockAdjustment | null {
  if (!value || typeof value !== "object") return null;
  const { solicitud_id, producto_id, variante_id, cantidad, fecha_salida, metodo_pago } = value as Record<string, unknown>;
  if (!isUuid(solicitud_id) || !isUuid(producto_id) || (variante_id !== null && !isUuid(variante_id))
    || typeof cantidad !== "number" || !Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > MAX_STOCK_ADJUSTMENT
    || !isStockAdjustmentDate(fecha_salida, today) || (metodo_pago !== null && !isStockPayment(metodo_pago))) return null;
  return { solicitud_id, producto_id, variante_id, cantidad, fecha_salida, metodo_pago };
}
