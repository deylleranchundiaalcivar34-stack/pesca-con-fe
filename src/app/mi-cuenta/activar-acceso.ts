"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { reportServerError } from "@/lib/safe-server-error";

export type ActivateAccessState = { message?: string };
const messages: Record<string, string> = {
  codigo_no_valido: "El código no está disponible para esta cuenta. Revisa que esté completo y que sea la invitación para tu correo.",
  codigo_vencido: "El código venció. Pide al dueño de la tienda una nueva invitación.",
  correo_sin_confirmar: "Confirma tu correo antes de activar el acceso administrativo.",
  acceso_inactivo: "Esta cuenta tiene un acceso administrativo inactivo. Contacta al dueño de la tienda para revisarlo.",
  cuenta_google: "Las cuentas creadas con Google tienen un perfil de cliente.",
};

export async function activateAdminAccess(_previous: ActivateAccessState, formData: FormData): Promise<ActivateAccessState> {
  const code = String(formData.get("codigo") ?? "").trim();
  if (code.length > 64 || !/^PCF[0-9A-F]{32}$/.test(code.toUpperCase().replace(/[\s-]/g, ""))) {
    return { message: "Escribe el código de invitación completo, tal como te lo compartieron." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const origin = await supabase.rpc("es_cuenta_google_cliente");
  if (origin.error || typeof origin.data !== "boolean") return { message: "No pudimos comprobar tu cuenta. Inténtalo nuevamente." };
  if (origin.data) return { message: messages.cuenta_google };
  const { data, error } = await supabase.rpc("canjear_invitacion_admin", { codigo_input: code });
  if (error) {
    reportServerError("No se pudo activar la invitación administrativa", error);
    return { message: "No pudimos comprobar tu invitación. Inténtalo nuevamente en un momento." };
  }
  if (data === "activada" || data === "ya_tiene_acceso") {
    revalidatePath("/mi-cuenta");
    revalidatePath("/admin/accesos");
    redirect("/admin/seguridad?next=/admin");
  }
  return { message: typeof data === "string" ? messages[data] ?? "No pudimos activar el acceso. Inténtalo nuevamente." : "No pudimos activar el acceso. Inténtalo nuevamente." };
}
