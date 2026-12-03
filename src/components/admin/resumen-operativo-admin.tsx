"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, PackageSearch, ShoppingBag } from "lucide-react";
import { AdminPagination } from "@/components/admin/paginador-admin";
import { StatusBadge } from "@/components/shared/insignia-estado";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { stockOptionKey, type StockOption } from "@/lib/ajustes-stock";
import { paginateAdminRows } from "@/lib/paginacion-admin";
import { formatCurrency, formatDate } from "@/lib/utilidades";
import type { Order } from "@/types/pedido";

type DashboardOrder = Pick<Order, "id" | "code" | "status" | "paymentStatus" | "paymentMethod" | "createdAt" | "total"> & {
  customerName: string;
};
type StockFilter = "all" | "out" | "low";
const pageSize = 4;

export function AdminOperationalSummary({ orders = [], stockAlerts = [] }: {
  orders?: DashboardOrder[];
  stockAlerts?: StockOption[];
}) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <StockAlertsCard alerts={stockAlerts} />
      <OrdersToAttendCard orders={orders} />
    </div>
  );
}

function StockAlertsCard({ alerts }: { alerts: StockOption[] }) {
  const [filter, setFilter] = useState<StockFilter>("all");
  const [page, setPage] = useState(1);
  const out = alerts.filter((option) => option.stock === 0);
  const low = alerts.filter((option) => option.stock > 0);
  const filters: { key: StockFilter; label: string; options: StockOption[] }[] = [
    { key: "all", label: "Todos", options: alerts },
    { key: "out", label: "Agotados", options: out },
    { key: "low", label: "Bajo stock", options: low },
  ];
  const pagination = paginateAdminRows(filter === "out" ? out : filter === "low" ? low : alerts, page, pageSize);

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <PackageSearch className="size-4 text-primary" aria-hidden="true" /> Alertas de inventario
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar alertas de inventario">
          {filters.map(({ key, label, options }) => (
            <Button key={key} type="button" size="sm" variant={filter === key ? "default" : "outline"}
              className="h-8 px-2.5" aria-pressed={filter === key} onClick={() => { setFilter(key); setPage(1); }}>
              {label} <span className="tabular-nums">{options.length}</span>
            </Button>
          ))}
        </div>
        {pagination.total ? (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            <ul className="divide-y divide-border">
              {pagination.items.map((option) => (
                <li key={stockOptionKey(option)}>
                  <Link href={`/admin/productos/${option.producto_id}/editar`}
                    className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none">
                    <div className="min-w-0 flex-1 wrap-anywhere">
                      <p className="text-sm font-semibold leading-5 text-dark-blue">{option.producto}</p>
                      {option.variante ? <p className="text-xs text-muted-foreground">{option.variante}</p> : null}
                    </div>
                    <Badge className="shrink-0 tabular-nums" variant={option.stock === 0 ? "destructive" : "warning"}>
                      {option.stock === 0 ? "Agotado" : `${option.stock} uds.`}
                    </Badge>
                    <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            {pagination.pageCount > 1 ? <AdminPagination label="alertas de inventario" {...pagination} onPageChange={setPage} className="border-t-0" /> : null}
          </div>
        ) : (
          <p className="rounded-lg bg-secondary/60 p-3 text-sm text-muted-foreground" role="status">
            {filter === "out" ? "No hay referencias agotadas." : filter === "low" ? "No hay referencias con 1 o 2 unidades." : "No hay referencias agotadas ni con bajo stock."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function OrdersToAttendCard({ orders }: { orders: DashboardOrder[] }) {
  const [page, setPage] = useState(1);
  const pagination = paginateAdminRows(orders, page, pageSize);

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-3">
        <CardTitle className="flex items-center gap-2">
          <ShoppingBag className="size-4 text-primary" aria-hidden="true" /> Pedidos por atender
          {orders.length > 0 ? <Badge variant="outline">{orders.length}</Badge> : null}
        </CardTitle>
        <Link href="/admin/pedidos" className="text-xs font-semibold text-primary hover:underline">Abrir pedidos</Link>
      </CardHeader>
      <CardContent>
        {pagination.total ? (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            <ul className="divide-y divide-border">
              {pagination.items.map((order) => (
                <li key={order.id}>
                  <Link href={{ pathname: "/admin/pedidos", query: { pedido: order.id } }}
                    className="block px-3 py-2.5 hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                    aria-label={`Abrir la ficha del pedido ${order.code}`}>
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <p className="text-sm font-semibold text-dark-blue">{order.code}</p>
                      {order.paymentStatus === "requiere_revision" && order.status === "pendiente_pago"
                        ? <Badge variant="warning">Pago por revisar</Badge> : <StatusBadge status={order.status} />}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{order.customerName}</p>
                    <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-xs">
                      <span className="text-muted-foreground">{order.paymentMethod === "payphone" ? "PayPhone" : "Transferencia"} · {formatDate(order.createdAt)}</span>
                      <span className="font-semibold text-dark-blue">{formatCurrency(order.total)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {pagination.pageCount > 1 ? <AdminPagination label="pedidos por atender" {...pagination} onPageChange={setPage} className="border-t-0" /> : null}
          </div>
        ) : (
          <p className="rounded-lg bg-secondary/60 p-3 text-sm text-muted-foreground">
            Estás al día con los pagos, envíos y retiros de la web.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
