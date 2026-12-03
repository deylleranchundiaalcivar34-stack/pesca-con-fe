import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminPagination } from "@/components/admin/paginador-admin";
import { StatusBadge } from "@/components/shared/insignia-estado";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { paginateAdminRows, readAdminPage } from "@/lib/paginacion-admin";
import { formatPromotionPeriod, getPromotionPhase, promotionPhases } from "@/lib/promociones";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { getAdminOrders } from "@/lib/supabase/data";
import { getAdminPromotions } from "@/lib/supabase/promociones";
import { formatCurrency, formatDate } from "@/lib/utilidades";

const path = "/admin/productos/promociones";

export default async function PromotionDetailsPage({ params, searchParams }: {
  params: Promise<{ codigo: string }>;
  searchParams: Promise<{ pagina?: string }>;
}) {
  const [{ supabase }, { codigo }, query] = await Promise.all([requireAdmin("catalog.write"), params, searchParams]);
  if (!/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(codigo)) notFound();
  const [{ events }, orders] = await Promise.all([getAdminPromotions(supabase), getAdminOrders(supabase, codigo)]);
  const event = events.find((entry) => entry.code === codigo);
  if (!event) notFound();
  const pagination = paginateAdminRows(orders, readAdminPage(query.pagina));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-black text-dark-blue sm:text-[1.625rem]">{event.name}</h1>
            <Badge variant="outline">{promotionPhases[getPromotionPhase(event)]}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{formatPromotionPeriod(event)}</p>
        </div>
        <Button asChild variant="outline"><Link href={path}><ArrowLeft aria-hidden="true" />Promociones</Link></Button>
      </header>
      <Card>
        <CardHeader><CardTitle>Pedidos con este descuento</CardTitle></CardHeader>
        <CardContent>
          {!orders.length ? <p className="text-sm text-muted-foreground">Todavía no hay pedidos relacionados.</p> : null}
          <ul className="divide-y divide-border">
            {pagination.items.map((order) => (
              <li key={order.id}>
                <Link href={{ pathname: "/admin/pedidos", query: { pedido: order.id } }} className="flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-3 text-sm hover:bg-secondary">
                  <span className="font-semibold text-dark-blue">{order.code} <span className="font-normal text-muted-foreground">· {formatDate(order.createdAt)}</span></span>
                  <span className="flex items-center gap-3"><strong className="text-emerald-700">−{formatCurrency(order.discount)}</strong><StatusBadge status={order.status} /></span>
                </Link>
              </li>
            ))}
          </ul>
          {pagination.pageCount > 1 ? <AdminPagination label="pedidos de la promoción" {...pagination} hrefForPage={(page) => `${path}/${codigo}${page > 1 ? `?pagina=${page}` : ""}`} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}
