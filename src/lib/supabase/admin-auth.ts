import "server-only";

import { cache } from "react";
import type { AdminPermission } from "@/lib/admin-permissions";
import { hasAdminPermission, isAdminRole } from "@/lib/admin-permissions";
import { createClient } from "@/lib/supabase/server";

const readAdminContext = cache(async () => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims.sub;
  const aal = claimsData?.claims.aal;

  if (claimsError || !userId) {
    throw new Error("No autenticado.");
  }

  const { data: admin, error: adminError } = await supabase
    .from("perfiles_admin")
    .select("id, rol")
    .eq("id", userId)
    .eq("activo", true)
    .maybeSingle();

  if (adminError || !admin || !isAdminRole(admin.rol)) {
    throw new Error("No autorizado.");
  }

  return { supabase, userId, role: admin.rol, aal };
});

export async function requireAdmin(
  permission: AdminPermission = "admin.access",
  options: { requireAal2?: boolean } = {},
) {
  const admin = await readAdminContext();
  if (!hasAdminPermission(admin.role, permission)) {
    throw new Error("No autorizado.");
  }
  if (options.requireAal2 !== false && admin.aal !== "aal2") {
    throw new Error("Se requiere verificacion en dos pasos.");
  }

  return admin;
}
