import { getEcuadorDateKey, ECUADOR_TIME_ZONE } from "@/lib/operacion-admin";
import { WELCOME_PROMOTION } from "@/lib/promocion-bienvenida";

export type PromotionEvent = {
  code: string;
  name: string;
  percentage: number;
  minimumSubtotal: number;
  maximumDiscount: number | null;
  firstPurchaseOnly: boolean;
  startsAt: string;
  endsAt: string;
  imageUrl: string | null;
  enabled: boolean;
};

export type PromotionPhase = "programada" | "activa" | "finalizada" | "desactivada";
export const promotionPhases: Record<PromotionPhase, string> = {
  programada: "Programada", activa: "Activa", finalizada: "Finalizada", desactivada: "Desactivada",
};

export const WELCOME_EVENT: PromotionEvent = {
  ...WELCOME_PROMOTION,
  name: "Bienvenida 10%",
  firstPurchaseOnly: true,
  imageUrl: "/images/promociones/pescador-bienvenida.webp",
  enabled: true,
};

const promotionDateFormatter = new Intl.DateTimeFormat("es-EC", { dateStyle: "long", timeZone: ECUADOR_TIME_ZONE });

export const PROMOTION_SETUP_MESSAGE = "La creación y el cambio de estado estarán disponibles cuando se habiliten las promociones en la base de datos.";

export function getPromotionPhase(event: PromotionEvent, now = new Date()): PromotionPhase {
  if (!event.enabled) return "desactivada";
  if (now.getTime() < Date.parse(event.startsAt)) return "programada";
  return now.getTime() < Date.parse(event.endsAt) ? "activa" : "finalizada";
}

export function formatPromotionEnd(event: Pick<PromotionEvent, "endsAt">) {
  return promotionDateFormatter.format(new Date(Date.parse(event.endsAt) - 1));
}

export function getActivePromotionBlockMessage(event: Pick<PromotionEvent, "name" | "endsAt">, available: boolean) {
  const status = `«${event.name}» está activa hasta el ${formatPromotionEnd(event)}. Solo puede haber una promoción activa a la vez.`;
  return available ? `${status} Espera a que termine o desactívala para crear otra.` : status;
}

export function formatPromotionPeriod(event: Pick<PromotionEvent, "startsAt" | "endsAt">) {
  return `${promotionDateFormatter.format(new Date(event.startsAt))} al ${formatPromotionEnd(event)}`;
}

export function promotionPercentage(event: Pick<PromotionEvent, "percentage">) {
  return new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(event.percentage * 100);
}

function readEcuadorDay(value: FormDataEntryValue | null) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(`${value}T00:00:00-05:00`);
  return Number.isFinite(date.getTime()) && getEcuadorDateKey(date) === value ? date : null;
}

function readAmount(value: FormDataEntryValue | null) {
  return typeof value === "string" && /^\d+(?:\.\d{1,2})?$/.test(value) ? Number(value) : NaN;
}

export function readPromotionDraft(form: FormData): Omit<PromotionEvent, "code" | "enabled" | "imageUrl"> | { error: string } {
  const nameInput = form.get("nombre");
  const name = typeof nameInput === "string" ? nameInput.trim() : "";
  const percentage = readAmount(form.get("porcentaje"));
  const minimumSubtotal = readAmount(form.get("minimo"));
  const maximumInput = form.get("tope");
  const maximumDiscount = maximumInput === "" ? null : readAmount(maximumInput);
  const startsAt = readEcuadorDay(form.get("desde"));
  const lastDay = readEcuadorDay(form.get("hasta"));

  if (!name || name.length > 100) return { error: "Escribe un nombre de hasta 100 caracteres." };
  if (!(percentage > 0 && percentage < 100)) return { error: "Escribe un porcentaje mayor a 0 y menor a 100." };
  if (!(minimumSubtotal >= 0 && minimumSubtotal <= 999999)
    || (maximumDiscount !== null && !(maximumDiscount > 0 && maximumDiscount <= 999999))) {
    return { error: "Revisa la compra mínima y el tope del descuento." };
  }
  if (!startsAt || !lastDay || startsAt > lastDay) return { error: "Revisa el rango de fechas de la promoción." };
  lastDay.setUTCDate(lastDay.getUTCDate() + 1);
  if (lastDay.getUTCFullYear() > 9999) return { error: "Revisa la fecha de finalización." };

  return {
    name, percentage: percentage / 100, minimumSubtotal, maximumDiscount,
    firstPurchaseOnly: form.get("primera_compra") === "si",
    startsAt: startsAt.toISOString(), endsAt: lastDay.toISOString(),
  };
}
