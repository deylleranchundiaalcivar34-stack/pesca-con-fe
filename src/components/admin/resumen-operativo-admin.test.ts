import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StockOption } from "@/lib/ajustes-stock";
import type { Order } from "@/types/pedido";
import { AdminWelcomePromotionCard } from "./promocion-bienvenida-admin";
import { AdminOperationalSummary } from "./resumen-operativo-admin";

const order: Order = {
  id: "pedido-1",
  code: "PCF-1",
  customer: { fullName: "Cliente de prueba", phone: "0999999999" },
  items: [],
  subtotal: 20,
  discount: 0,
  shipping: 0,
  paymentFee: 0,
  total: 20,
  status: "pendiente_pago",
  paymentMethod: "transferencia",
  paymentStatus: "pendiente",
  deliveryType: "retiro_local",
  createdAt: "2026-08-22T15:00:00.000Z",
};

const stock = {
  producto_id: "producto-1",
  producto: "Producto de prueba",
  variante_id: "variante-1",
  variante: "Azul",
  sku: "SKU-1",
  stock: 0,
  disponible: 0,
} satisfies StockOption;

const dashboardOrder = { ...order, customerName: order.customer.fullName, paymentMethod: "payphone" as const };

describe("resumen operativo del administrador", () => {
  it("enlaza al pedido de PayPhone y muestra la variante agotada con enlace al producto", () => {
    const html = renderToStaticMarkup(
      createElement(AdminOperationalSummary, { orders: [dashboardOrder], stockAlerts: [stock] }),
    );

    expect(html).toContain("/admin/pedidos?pedido=pedido-1");
    expect(html).toContain("/admin/productos/producto-1/editar");
    expect(html).toContain("PayPhone");
    expect(html).toContain("Azul");
    expect(html).toContain("Agotado");
  });

  it("muestra hasta cuatro avisos de cada lista, con acceso a la página siguiente", () => {
    const orders = Array.from({ length: 5 }, (_, index) => ({ ...dashboardOrder, id: `pedido-paginado-${index}` }));
    const stockAlerts = Array.from({ length: 5 }, (_, index) => ({ ...stock, producto_id: `producto-paginado-${index}` }));
    const html = renderToStaticMarkup(createElement(AdminOperationalSummary, { orders, stockAlerts }));

    expect(html).toContain("pedido-paginado-3");
    expect(html).toContain("producto-paginado-3");
    expect(html).not.toContain("pedido-paginado-4");
    expect(html).not.toContain("producto-paginado-4");
    expect(html.match(/Página siguiente/g)).toHaveLength(2);
  });

  it("renderiza un estado vacío con ambas listas vacías", () => {
    const html = renderToStaticMarkup(createElement(AdminOperationalSummary, {}));
    expect(html).toContain("No hay referencias agotadas");
    expect(html).toContain("Estás al día");
  });

  it("resume la promoción en el dashboard sin crear un módulo financiero", () => {
    const html = renderToStaticMarkup(
      createElement(AdminWelcomePromotionCard, {
        orders: [{ ...order, discount: 5 }],
        nowIso: "2026-08-22T17:00:00.000Z",
      }),
    );

    expect(html).toContain("Descuentos activos");
    expect(html).toContain("Bienvenida 10%");
    expect(html).toContain("pedido(s) con compra confirmada");
    expect(html).not.toContain("Rentabilidad");
  });

});
