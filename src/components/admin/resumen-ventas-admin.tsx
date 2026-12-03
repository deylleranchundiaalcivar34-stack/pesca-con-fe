"use client";

import { useMemo, useState } from "react";
import { ChevronDown, CreditCard, DollarSign, TrendingUp } from "lucide-react";
import type { Order } from "@/types/pedido";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/utilidades";
import { getEcuadorDateKey } from "@/lib/operacion-admin";
import { paginateAdminRows } from "@/lib/paginacion-admin";
import { AdminPagination } from "@/components/admin/paginador-admin";

type Period = "today" | "week" | "month" | "year" | "custom";
type SalesOrder = Pick<Order, "createdAt" | "paidAt" | "paymentMethod" | "paymentStatus" | "status" | "total">;

const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Hoy" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
  { value: "year", label: "Año" },
  { value: "custom", label: "Rango" },
];

function isCollected(order: SalesOrder) {
  return order.paymentStatus === "aprobado";
}

function rangeFor(period: Period, start: string, end: string) {
  const today = new Date();
  const todayKey = getEcuadorDateKey(today);
  const startDate = new Date(today);

  if (period === "week") startDate.setDate(today.getDate() - 6);
  if (period === "month") startDate.setDate(today.getDate() - 29);
  if (period === "year") startDate.setFullYear(today.getFullYear() - 1);

  return {
    start: period === "custom" ? start : period === "today" ? todayKey : getEcuadorDateKey(startDate),
    end: period === "custom" ? end : todayKey,
  };
}

// Analítica de ventas basada únicamente en pedidos ya cobrados.
export function AdminSalesSummary({ orders }: { orders: SalesOrder[] }) {
  const [period, setPeriod] = useState<Period>("week");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [page, setPage] = useState(1);
  const range = rangeFor(period, customStart, customEnd);

  const inRangeOrders = useMemo(
    () =>
      orders.filter((order) => {
        const key = getEcuadorDateKey(order.createdAt);
        return (!range.start || key >= range.start) && (!range.end || key <= range.end);
      }),
    [orders, range.end, range.start],
  );
  const collected = useMemo(
    () =>
      orders.filter((order) => {
        if (!isCollected(order)) return false;
        const key = getEcuadorDateKey(order.paidAt ?? order.createdAt);
        return (!range.start || key >= range.start) && (!range.end || key <= range.end);
      }),
    [orders, range.end, range.start],
  );
  const total = collected.reduce((sum, order) => sum + order.total, 0);
  const saleCount = collected.length;
  const average = saleCount ? total / saleCount : 0;
  const pending = inRangeOrders.filter((order) => order.status === "pendiente_pago");
  const payphoneTotal = collected
    .filter((order) => order.paymentMethod === "payphone")
    .reduce((sum, order) => sum + order.total, 0);
  const otherTotal = total - payphoneTotal;

  const dailyRows = (() => {
    const byDay = new Map<string, { total: number; orders: number }>();
    for (const order of collected) {
      const key = getEcuadorDateKey(order.paidAt ?? order.createdAt);
      const current = byDay.get(key) ?? { total: 0, orders: 0 };
      current.total += order.total;
      current.orders += 1;
      byDay.set(key, current);
    }
    return [...byDay.entries()]
      .map(([date, values]) => ({ date, ...values }))
      .sort((a, b) => b.date.localeCompare(a.date));
  })();
  const maxDaily = Math.max(...dailyRows.map((row) => row.total), 1);
  const pagination = paginateAdminRows(dailyRows, page);

  return (
    <section aria-label="Resumen de ventas">
      <Card className="overflow-hidden border-primary/15">
        <CardContent className="flex flex-col gap-3 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="flex items-center gap-2 text-dark-blue">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-white">
                <TrendingUp className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-bold">Ventas del sitio</h2>
                <p className="text-xs text-muted-foreground">Cobros de los pedidos generados en la web.</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {PERIODS.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={period === item.value ? "default" : "outline"}
                aria-pressed={period === item.value}
                onClick={() => { setPeriod(item.value); setPage(1); }}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </CardContent>
        {period === "custom" ? (
          <CardContent className="grid gap-3 border-t border-border bg-secondary/45 p-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium text-dark-blue">
              Desde
              <Input type="date" value={customStart} onChange={(event) => { setCustomStart(event.target.value); setPage(1); }} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-dark-blue">
              Hasta
              <Input type="date" value={customEnd} onChange={(event) => { setCustomEnd(event.target.value); setPage(1); }} />
            </label>
          </CardContent>
        ) : null}
        <CardContent className="grid grid-cols-2 gap-2 pt-0 sm:gap-3">
          <Metric icon={DollarSign} title="Ventas cobradas" value={formatCurrency(total)} helper={`${saleCount} pedido(s) cobrado(s)`} />
          <Metric icon={CreditCard} title="PayPhone" value={formatCurrency(payphoneTotal)} helper={`Transferencia: ${formatCurrency(otherTotal)}`} />
        </CardContent>

        <details className="group border-t border-border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-dark-blue hover:bg-secondary/60 [&::-webkit-details-marker]:hidden">
            Ver detalle de ventas <ChevronDown className="size-4 text-primary group-open:rotate-180" aria-hidden="true" />
          </summary>
          <CardContent className="grid gap-4 pt-2 xl:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-3">
              <div>
                <h3 className="font-semibold text-dark-blue">Registro diario de ventas</h3>
                <p className="text-xs text-muted-foreground">Monto bruto por día antes de comisiones.</p>
              </div>
              {dailyRows.length ? pagination.items.map((row) => (
                <div key={row.date} className="grid gap-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium text-dark-blue">{new Intl.DateTimeFormat("es-EC", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Guayaquil" }).format(new Date(`${row.date}T12:00:00Z`))}</span>
                    <span className="font-semibold">{formatCurrency(row.total)} <span className="font-normal text-muted-foreground">· {row.orders} ped.</span></span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max((row.total / maxDaily) * 100, 4)}%` }} />
                  </div>
                </div>
              )) : <EmptyState />}
              <AdminPagination label="registro diario de ventas" {...pagination} onPageChange={setPage} />
            </div>
            <div className="space-y-2 text-sm">
              <SummaryLine label="Pedidos web creados" value={String(inRangeOrders.length)} />
              <SummaryLine label="Ticket promedio" value={formatCurrency(average)} />
              <SummaryLine label="Pagos pendientes del período" value={String(pending.length)} />
            </div>
          </CardContent>
        </details>
      </Card>
    </section>
  );
}

function Metric({ icon: Icon, title, value, helper }: { icon: typeof DollarSign; title: string; value: string; helper: string }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-2 rounded-lg bg-secondary/60 p-3">
      <div className="min-w-0 wrap-anywhere">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <p className="text-lg font-black tabular-nums text-dark-blue">{value}</p>
        <p className="text-xs text-muted-foreground">{helper}</p>
      </div>
      <Icon className="hidden size-5 shrink-0 text-primary sm:block" aria-hidden="true" />
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary/60 px-3 py-2.5"><span className="text-muted-foreground">{label}</span><span className="font-bold text-dark-blue">{value}</span></div>;
}

function EmptyState() {
  return <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No hay ventas cobradas para este periodo.</div>;
}
