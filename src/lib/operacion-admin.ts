import type { OrderStatus } from "@/types/pedido";

export const ECUADOR_TIME_ZONE = "America/Guayaquil";

const ecuadorDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ECUADOR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// Una existencia en cero se mantiene como agotada; bajo stock significa 1 o 2.
export function isLowStock(stock: number) {
  return stock > 0 && stock < 3;
}

export function isOrderToAttend(status: OrderStatus) {
  return status === "pendiente_pago" || status === "pagado_confirmado" || status === "listo_retiro";
}

// Evita que el servidor de Vercel (UTC) cambie el día operativo de la tienda.
export function getEcuadorDateKey(value: Date | string) {
  return ecuadorDateFormatter.format(new Date(value));
}

export function isTodayInEcuador(value: Date | string, now: Date = new Date()) {
  return getEcuadorDateKey(value) === getEcuadorDateKey(now);
}

export function resolveSelectedOrderId(
  requestedOrder: string | string[] | undefined,
  availableOrderIds: Iterable<string>,
) {
  if (typeof requestedOrder !== "string") return null;
  return new Set(availableOrderIds).has(requestedOrder) ? requestedOrder : null;
}
