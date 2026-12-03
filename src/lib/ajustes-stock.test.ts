import { describe, expect, it } from "vitest";
import { isStockAdjustmentDate, readStockAdjustment } from "./ajustes-stock";

const today = "2026-12-03";
const adjustment = {
  solicitud_id: "11111111-1111-4111-8111-111111111111",
  producto_id: "22222222-2222-4222-8222-222222222222",
  variante_id: "33333333-3333-4333-8333-333333333333",
  cantidad: 3,
  fecha_salida: "2026-12-02",
  metodo_pago: null,
};

describe("descuento de unidades", () => {
  it("acepta una salida anterior y un método de pago opcional", () => {
    expect(readStockAdjustment(adjustment, today)).toEqual(adjustment);
    const withPayment = { ...adjustment, metodo_pago: "datafast" };
    expect(readStockAdjustment(withPayment, today)).toEqual(withPayment);
  });

  it("rechaza fechas futuras o inexistentes", () => {
    expect(isStockAdjustmentDate("2026-12-04", today)).toBe(false);
    expect(isStockAdjustmentDate("2026-02-29", today)).toBe(false);
  });

  it("exige cantidades enteras positivas y una referencia válida", () => {
    for (const cantidad of [0, -1, 1.5, Infinity, 1000000]) {
      expect(readStockAdjustment({ ...adjustment, cantidad }, today)).toBeNull();
    }
    expect(readStockAdjustment({ ...adjustment, variante_id: "rojo" }, today)).toBeNull();
    expect(readStockAdjustment({ ...adjustment, metodo_pago: "constructor" }, today)).toBeNull();
  });
});
