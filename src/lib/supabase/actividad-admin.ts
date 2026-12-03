import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { ORDER_STATUS_LABELS } from "@/lib/constantes";
import { ADMIN_PAGE_SIZE, getAdminPage, paginateAdminRows } from "@/lib/paginacion-admin";
import type { AdminActivitySummary } from "@/lib/resumen-actividad-admin";
import { readAllRows } from "./consultas-paginadas";

export type TeamMember = {
  id: string;
  nombre_completo: string;
  rol: "dueno" | "admin";
  activo: boolean;
};

type Invitation = { id: string; correo: string; creada_en: string; vence_en: string };

type Activity = {
  id: number;
  fecha: string;
  evento: string;
  recurso: string;
  cambios: string[];
  estado: string | null;
  pago_confirmado: boolean;
};

const activityLabels: Record<string, string> = {
  "insert.productos": "Creó un producto",
  "update.productos": "Editó un producto",
  "delete.productos": "Eliminó un producto",
  "update.pedidos": "Actualizó un pedido",
};

const fieldLabels: Record<string, string> = {
  nombre: "nombre", sku: "SKU", precio: "precio", precio_oferta: "oferta", stock: "existencias",
  descripcion: "descripción", caracteristicas: "características", marca_id: "marca",
  catalogo_nodo_id: "clasificación", activo: "visibilidad", destacado: "destacado",
  youtube_video_id: "video", nombre_opcion_base: "nombre de la opción base",
};

function summarizeActivity(entry: Activity): AdminActivitySummary {
  const changes = Array.isArray(entry.cambios)
    ? entry.cambios.filter((field) => Object.hasOwn(fieldLabels, field)).map((field) => fieldLabels[field])
    : [];
  const status = entry.estado && Object.hasOwn(ORDER_STATUS_LABELS, entry.estado)
    ? ORDER_STATUS_LABELS[entry.estado as keyof typeof ORDER_STATUS_LABELS]
    : null;
  return {
    id: entry.id,
    date: entry.fecha,
    action: entry.pago_confirmado ? "Confirmó el pago de un pedido" : activityLabels[entry.evento],
    resource: entry.recurso,
    detail: status ?? (changes.length ? `Cambió ${changes.join(", ")}` : ""),
  };
}

type PageQuery = (from: number, to: number, count?: "exact") => PromiseLike<{
  count: number | null;
  data: unknown;
  error: { code: string } | null;
}>;

async function readPagedRpc<T>(page: number, query: PageQuery) {
  const first = await query(0, ADMIN_PAGE_SIZE - 1, "exact");
  const pagination = getAdminPage(first.count ?? 0, page);
  const result = pagination.offset && !first.error ? await query(pagination.offset, pagination.last - 1) : first;
  const items = Array.isArray(result.data) ? result.data as T[] : [];
  return { ...pagination, items, error: result.error };
}

function isMissingFunction(error: { code: string } | null) {
  return error?.code === "PGRST202" || error?.code === "42883";
}

export function readAdminTeam(supabase: SupabaseClient) {
  return readAllRows((from, to) => supabase.from("perfiles_admin")
    .select("id,nombre_completo,rol,activo")
    .in("rol", ["dueno", "admin"])
    .order("id")
    .range(from, to)
    .returns<TeamMember[]>());
}

export async function readAdminActivity(
  supabase: SupabaseClient,
  { page, memberId, since, canViewTeam }: { page: number; memberId: string; since: string; canViewTeam: boolean },
) {
  let result = await readPagedRpc<Activity>(page, (from, to, count) =>
    supabase.rpc("actividad_equipo_admin", { actor_input: memberId }, { get: true, count })
      .select("id,fecha,evento,recurso,cambios,estado,pago_confirmado")
      .gte("fecha", since)
      .order("fecha", { ascending: false }).order("id", { ascending: false })
      .range(from, to),
  );
  if (isMissingFunction(result.error)) {
    // El RPC anterior limita el historial y solo devuelve el nombre del actor.
    const team = canViewTeam ? await readAdminTeam(supabase) : null;
    const member = team?.find((profile) => profile.activo && profile.id === memberId);
    if (team && (!member || team.filter((profile) => profile.nombre_completo === member.nombre_completo).length !== 1)) {
      return { ...getAdminPage(0, page), items: [], error: null };
    }
    result = await readPagedRpc<Activity>(page, (from, to, count) => {
      const query = supabase.rpc("historial_acceso_admin", {}, { get: true, count })
        .select("id,fecha,evento,recurso,cambios,estado,pago_confirmado")
        .in("evento", Object.keys(activityLabels))
        .gte("fecha", since);
      return (member ? query.eq("administrador", member.nombre_completo) : query)
        .order("fecha", { ascending: false }).order("id", { ascending: false })
        .range(from, to);
    });
  }
  return { ...result, items: result.items.map(summarizeActivity) };
}

export async function readPendingAdminInvitations(supabase: SupabaseClient, page: number) {
  const result = await readPagedRpc<Invitation>(page, (from, to, count) =>
    supabase.rpc("invitaciones_pendientes_admin", {}, { get: true, count })
      .order("creada_en", { ascending: false }).order("id", { ascending: false })
      .range(from, to),
  );
  if (!isMissingFunction(result.error)) return result;

  const previous = await supabase.rpc("listar_invitaciones_admin");
  const previousRows = Array.isArray(previous.data) ? previous.data as (Invitation & { estado: string })[] : [];
  const pending = previousRows.filter((invitation) => invitation.estado === "pendiente");
  return { ...paginateAdminRows(pending, page), error: previous.error };
}
