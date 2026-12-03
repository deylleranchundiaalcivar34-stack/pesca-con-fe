"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { reportServerError } from "@/lib/safe-server-error";

export type CreateInvitationState = { message?: string; code?: string; email?: string; expiresAt?: string };
export type RetireAdminState = { message?: string };

export async function retireAdminAccess(_previous: RetireAdminState, formData: FormData): Promise<RetireAdminState> {
  const { supabase, userId } = await requireAdmin("roles.manage");
  const id = String(formData.get("usuario") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return { message: "No pudimos identificar la cuenta. Actualiza la página y vuelve a intentarlo." };
  }
  if (id.toLowerCase() === userId?.toLowerCase()) return { message: "Tu cuenta de dueño está protegida." };
  const { data, error } = await supabase.rpc("retirar_acceso_admin", { usuario_input: id });
  if (error) {
    reportServerError("No se pudo retirar el acceso administrativo", error);
    return { message: "No pudimos retirar el acceso. Inténtalo nuevamente en un momento." };
  }
  if (data !== "retirado" && data !== "ya_retirado") {
    return { message: data === "cuenta_protegida" ? "Las cuentas de dueño están protegidas. Esta opción solo permite retirar el acceso de administradores."
      : "La cuenta ya no está disponible. Actualiza la página para revisar el equipo." };
  }
  revalidatePath("/admin/accesos");
  revalidatePath("/mi-cuenta");
  redirect(`/admin/accesos?resultado=${data === "retirado" ? "acceso_retirado" : "ya_retirado"}`);
}

export async function createAdminInvitation(_previous: CreateInvitationState, formData: FormData): Promise<CreateInvitationState> {
  const { supabase } = await requireAdmin("roles.manage");
  const email = String(formData.get("correo") ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { message: "Escribe el correo válido de la persona que vas a invitar." };
  }
  const { data, error } = await supabase.rpc("crear_invitacion_admin", { correo_input: email });
  if (error) {
    reportServerError("No se pudo crear la invitación administrativa", error);
    return { message: "No pudimos generar la invitación. Inténtalo nuevamente." };
  }
  if (data?.resultado === "acceso_existente") {
    return { message: "Ese correo ya tiene un perfil administrativo. Revisa su estado en Cuentas del equipo." };
  }
  if (data?.resultado === "cuenta_google") {
    return { message: "Ese correo tiene una cuenta creada con Google y un perfil de cliente. Para incorporar al equipo, utiliza una cuenta creada con el formulario de Pesca Con Fe." };
  }
  if (data?.resultado !== "creada" || typeof data.codigo !== "string" || typeof data.vence_en !== "string") {
    return { message: "No pudimos generar la invitación. Revisa el correo e inténtalo nuevamente." };
  }
  revalidatePath("/admin/accesos");
  return { code: data.codigo, email: data.correo, expiresAt: data.vence_en };
}

export async function revokeAdminInvitation(formData: FormData) {
  const { supabase } = await requireAdmin("roles.manage");
  const id = String(formData.get("invitacion") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    redirect("/admin/accesos?resultado=error");
  }
  const { data, error } = await supabase.rpc("revocar_invitacion_admin", { invitacion_input: id });
  if (error) reportServerError("No se pudo cancelar la invitación administrativa", error);
  revalidatePath("/admin/accesos");
  redirect("/admin/accesos?resultado=" + (!error && data === "revocada" ? "revocada" : "error"));
}
