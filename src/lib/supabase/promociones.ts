import "server-only";

import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient } from "@/lib/supabase/publico";
import { readAllRows } from "@/lib/supabase/consultas-paginadas";
import { getPromotionPhase, WELCOME_EVENT, type PromotionEvent } from "@/lib/promociones";
import type { WelcomePromotionStatus } from "@/lib/promocion-bienvenida";

export const PROMOTION_CACHE_TAG = "promotion-events";

const columns = "codigo,nombre,porcentaje,compra_minima,tope_descuento,primera_compra,desde,hasta,imagen_url,habilitada";

type PromotionRow = {
  codigo: string;
  nombre: string;
  porcentaje: number | string;
  compra_minima: number | string;
  tope_descuento: number | string | null;
  primera_compra: boolean;
  desde: string;
  hasta: string;
  imagen_url: string | null;
  habilitada: boolean;
};

function mapPromotion(row: PromotionRow): PromotionEvent {
  return {
    code: row.codigo, name: row.nombre, percentage: Number(row.porcentaje),
    minimumSubtotal: Number(row.compra_minima), maximumDiscount: row.tope_descuento === null ? null : Number(row.tope_descuento),
    firstPurchaseOnly: row.primera_compra, startsAt: row.desde, endsAt: row.hasta,
    imageUrl: row.imagen_url, enabled: row.habilitada,
  };
}

export function isPromotionSchemaMissing(error: { code?: string } | null) {
  return error?.code === "PGRST205" || error?.code === "42P01" || error?.code === "PGRST202" || error?.code === "42883";
}

async function readActivePromotion(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc("evento_descuento_activo", {}, { get: true })
    .maybeSingle<PromotionRow>();
  return { event: data ? mapPromotion(data) : null, error };
}

const readCachedActivePromotion = unstable_cache(async () => {
  const { event, error } = await readActivePromotion(createPublicClient());
  if (isPromotionSchemaMissing(error)) return WELCOME_EVENT;
  if (error) throw new Error(error.message);
  return event;
}, ["public-active-promotion"], { tags: [PROMOTION_CACHE_TAG], revalidate: 30 });

export async function getActivePromotion() {
  const event = await readCachedActivePromotion().catch(() => null);
  return event && getPromotionPhase(event) === "activa" ? event : null;
}

export async function getAdminPromotionCreationStatus(supabase: SupabaseClient) {
  const { event, error } = await readActivePromotion(supabase);
  if (isPromotionSchemaMissing(error)) {
    return { active: getPromotionPhase(WELCOME_EVENT) === "activa" ? WELCOME_EVENT : null, available: false };
  }
  if (error) throw new Error(error.message);
  return { active: event, available: true };
}

export async function getAdminPromotions(supabase: SupabaseClient) {
  let available = true;
  const rows = await readAllRows<PromotionRow>(async (from, to) => {
    const response = await supabase.from("eventos_descuento").select(columns)
      .order("desde", { ascending: false }).order("codigo").range(from, to).returns<PromotionRow[]>();
    if (!isPromotionSchemaMissing(response.error)) return response;
    available = false;
    return { data: [], error: null };
  });
  return { available, events: available ? rows.map(mapPromotion) : [WELCOME_EVENT] };
}

export async function getCheckoutPromotion(supabase: SupabaseClient): Promise<{
  event: PromotionEvent | null;
  status: WelcomePromotionStatus;
}> {
  const result = await supabase.rpc("estado_evento_descuento", {}, { get: true })
    .single<{ estado: WelcomePromotionStatus; evento: PromotionRow | null }>();
  if (isPromotionSchemaMissing(result.error)) {
    const previous = await supabase.rpc("obtener_estado_promocion_bienvenida")
      .single<{ estado: WelcomePromotionStatus }>();
    return {
      event: getPromotionPhase(WELCOME_EVENT) === "activa" ? WELCOME_EVENT : null,
      status: previous.data?.estado ?? "no_autenticado",
    };
  }
  if (result.error) throw new Error(result.error.message);
  return { event: result.data.evento ? mapPromotion(result.data.evento) : null, status: result.data.estado };
}
