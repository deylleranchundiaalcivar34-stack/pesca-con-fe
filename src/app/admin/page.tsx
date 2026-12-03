import Link from "next/link";
import { PackageMinus, PackagePlus } from "lucide-react";
import { AdminWelcomePromotionCard } from "@/components/admin/promocion-bienvenida-admin";
import { AdminOperationalSummary } from "@/components/admin/resumen-operativo-admin";
import { AdminSalesSummary } from "@/components/admin/resumen-ventas-admin";
import { RecentStockAdjustments } from "@/components/admin/ultimos-ajustes";
import { Button } from "@/components/ui/button";
import { isOrderToAttend } from "@/lib/operacion-admin";
import { adminNameCollator } from "@/lib/paginacion-admin";
import { getAdminOrders } from "@/lib/supabase/data";
import { getInventoryStockOptions, getRecentStockAdjustments } from "@/lib/supabase/inventario-admin";
import { getActivePromotion } from "@/lib/supabase/promociones";
import { createClient } from "@/lib/supabase/server";

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const [orders, inventory, adjustments, promotion] = await Promise.all([
    getAdminOrders(supabase),
    getInventoryStockOptions(supabase, { alertsOnly: true }),
    getRecentStockAdjustments(supabase),
    getActivePromotion(),
  ]);
  const today = new Date();
  const ordersToAttend = orders.filter((order) => isOrderToAttend(order.status)).reverse().map((order) => ({
    id: order.id, code: order.code, status: order.status, createdAt: order.createdAt,
    paymentMethod: order.paymentMethod, paymentStatus: order.paymentStatus,
    customerName: order.customer.fullName, total: order.total,
  }));
  const promotionOrders = orders.filter((order) => promotion && order.promotionCode === promotion.code && order.discount > 0)
    .map(({ id, code, createdAt, discount, status, paymentStatus, customer }) => ({
      id, code, createdAt, discount, status, paymentStatus, customer: { fullName: customer.fullName },
    }));
  const stockAlerts = inventory.options.sort((first, second) => first.stock - second.stock
      || adminNameCollator.compare(first.producto, second.producto)
      || adminNameCollator.compare(first.variante ?? "", second.variante ?? ""));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black text-dark-blue sm:text-[1.625rem]">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Controla pedidos, pagos e inventario desde un solo lugar.
          </p>
        </div>
        <div className="grid gap-2 sm:flex sm:shrink-0">
          <Button asChild variant="outline">
            <Link href="/admin/productos/nuevo"><PackagePlus aria-hidden="true" />Crear producto</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/productos/descontar"><PackageMinus aria-hidden="true" />Descontar unidades</Link>
          </Button>
        </div>
      </div>

      <AdminOperationalSummary orders={ordersToAttend} stockAlerts={stockAlerts} />
      {promotion ? <AdminWelcomePromotionCard event={promotion} orders={promotionOrders} nowIso={today.toISOString()} /> : null}
      {adjustments?.length ? <RecentStockAdjustments items={adjustments} /> : null}
      <AdminSalesSummary orders={orders.map(({ createdAt, paidAt, paymentMethod, paymentStatus, status, total }) => ({
        createdAt, paidAt, paymentMethod, paymentStatus, status, total,
      }))} />
    </div>
  );
}
