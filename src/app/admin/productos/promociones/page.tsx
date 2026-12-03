import Link from "next/link";
import { BadgePercent, CalendarDays, CircleAlert, Plus } from "lucide-react";
import { AdminPagination } from "@/components/admin/paginador-admin";
import { PromotionStatusButton } from "@/components/admin/boton-estado-promocion";
import Image from "@/components/shared/imagen-optimizada";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { paginateAdminRows, readAdminPage } from "@/lib/paginacion-admin";
import { formatPromotionPeriod, getPromotionPhase, PROMOTION_SETUP_MESSAGE, promotionPercentage, promotionPhases, type PromotionEvent } from "@/lib/promociones";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { getAdminPromotions } from "@/lib/supabase/promociones";
import { formatCurrency } from "@/lib/utilidades";

const path = "/admin/productos/promociones";

export default async function PromotionsPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const [{ supabase }, query] = await Promise.all([requireAdmin("catalog.write"), searchParams]);
  const { events, available } = await getAdminPromotions(supabase);
  const now = new Date();
  const active = events.find((event) => getPromotionPhase(event, now) === "activa");
  const next = events.findLast((event) => getPromotionPhase(event, now) === "programada");
  const pagination = paginateAdminRows(events.filter((event) => event !== active), readAdminPage(query.pagina));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-dark-blue sm:text-[1.625rem]">Promociones</h1>
          <p className="mt-1 text-sm text-muted-foreground">Programa descuentos y consulta los pedidos asociados.</p>
        </div>
        <Button asChild><Link href={`${path}/nueva`}><Plus aria-hidden="true" />Crear promoción</Link></Button>
      </header>

      {!available ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-white p-3 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {PROMOTION_SETUP_MESSAGE}
        </p>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-dark-blue">
            <BadgePercent className="size-5 text-primary" aria-hidden="true" /> Promoción vigente
          </h2>
        </CardHeader>
        <CardContent>
          {active ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {active.imageUrl ? (
                <div className="relative h-28 shrink-0 overflow-hidden rounded-lg bg-secondary sm:w-36">
                  <Image src={active.imageUrl} alt="" fill sizes="(max-width: 639px) calc(100vw - 3rem), 144px" className="object-cover" />
                </div>
              ) : null}
              <div className="min-w-0 flex-1 space-y-2 wrap-anywhere">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-bold text-dark-blue">{active.name}</h3>
                  <Badge variant="success">Activa</Badge>
                </div>
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                  <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {formatPromotionPeriod(active)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{promotionPercentage(active)} % de descuento</Badge>
                  {active.minimumSubtotal > 0 ? <Badge variant="muted">Compra mínima de {formatCurrency(active.minimumSubtotal)}</Badge> : null}
                  {active.maximumDiscount !== null ? <Badge variant="muted">Tope de {formatCurrency(active.maximumDiscount)}</Badge> : null}
                  {active.firstPurchaseOnly ? <Badge variant="muted">Solo primera compra</Badge> : null}
                </div>
              </div>
              <PromotionActions event={active} available={available} now={now} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No hay ninguna promoción activa. {next ? `La próxima es «${next.name}», del ${formatPromotionPeriod(next)}.` : null}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <h2 className="text-lg font-semibold text-dark-blue">{active ? "Otras promociones" : "Promociones guardadas"}</h2>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {!pagination.total ? <p className="py-2 text-sm text-muted-foreground">Aquí aparecerán las promociones programadas, finalizadas y desactivadas.</p> : null}
          {pagination.items.map((event) => {
            const phase = getPromotionPhase(event, now);
            return (
              <div key={event.code} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-primary" aria-hidden="true">
                    {event.imageUrl ? <Image src={event.imageUrl} alt="" width={48} height={48} className="size-full object-cover" /> : <BadgePercent className="size-5" />}
                  </span>
                  <div className="min-w-0 wrap-anywhere">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-dark-blue">{event.name}</p>
                      <Badge variant={phase === "activa" ? "success" : phase === "programada" ? "warning" : "muted"}>{promotionPhases[phase]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{promotionPercentage(event)} % · {formatPromotionPeriod(event)}</p>
                  </div>
                </div>
                <PromotionActions event={event} available={available} now={now} />
              </div>
            );
          })}
        </CardContent>
        {pagination.pageCount > 1 ? <AdminPagination label="promociones" {...pagination} hrefForPage={(page) => page === 1 ? path : `${path}?pagina=${page}`} /> : null}
      </Card>
    </div>
  );
}

function PromotionActions({ event, available, now }: { event: PromotionEvent; available: boolean; now: Date }) {
  return (
    <div className="flex shrink-0 flex-wrap items-start gap-2">
      <Button asChild variant="outline" size="sm"><Link href={`${path}/${event.code}`}>Ver pedidos</Link></Button>
      {available && Date.parse(event.endsAt) > now.getTime() ? (
        <PromotionStatusButton code={event.code} enabled={event.enabled} />
      ) : null}
    </div>
  );
}
