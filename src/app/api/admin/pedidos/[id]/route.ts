import { requireAdmin } from "@/lib/supabase/admin-auth";
import { getAdminOrderDetails } from "@/lib/supabase/data";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await requireAdmin("orders.read").catch(() => null);
  if (!admin) return Response.json({ error: "Tu sesión no tiene acceso al pedido." }, { headers, status: 403 });
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Pedido no válido." }, { headers, status: 400 });
  }

  try {
    const details = await getAdminOrderDetails(admin.supabase, id);
    if (!details) return Response.json({ error: "No encontramos el pedido." }, { headers, status: 404 });
    return Response.json(details, { headers });
  } catch {
    return Response.json({ error: "No pudimos cargar la ficha del pedido." }, { headers, status: 503 });
  }
}
