import { hasAdminPermission } from "@/lib/admin-permissions";
import { readAdminPage } from "@/lib/paginacion-admin";
import { readAdminActivityPeriod } from "@/lib/resumen-actividad-admin";
import { readAdminActivity } from "@/lib/supabase/actividad-admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";

const headers = { "Cache-Control": "private, no-store" };
const dayInMilliseconds = 24 * 60 * 60 * 1000;

function errorResponse(status: number, error: string) {
  return Response.json({ error }, { headers, status });
}

export async function GET(request: Request) {
  const admin = await requireAdmin().catch(() => null);
  if (!admin) return errorResponse(403, "Tu sesión no tiene acceso al historial.");

  const params = new URL(request.url).searchParams;
  const userId = admin.userId.toLowerCase();
  const memberId = (params.get("persona") ?? userId).toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(memberId)) {
    return errorResponse(400, "La cuenta seleccionada no es válida.");
  }

  const canViewTeam = hasAdminPermission(admin.role, "roles.manage");
  if (!canViewTeam && memberId !== userId) {
    return errorResponse(403, "Tu cuenta solo puede consultar su propia actividad.");
  }

  const page = readAdminPage(params.get("pagina") ?? undefined);
  const days = readAdminActivityPeriod(params.get("dias"));
  const since = new Date(Date.now() - days * dayInMilliseconds).toISOString();
  const result = await readAdminActivity(admin.supabase, { page, memberId, since, canViewTeam }).catch(() => null);
  if (!result || result.error) return errorResponse(503, "No pudimos cargar la actividad. Inténtalo de nuevo.");

  const { page: currentPage, pageCount, total, offset, first, last, items } = result;
  return Response.json({ page: currentPage, pageCount, total, offset, first, last, items }, { headers });
}
