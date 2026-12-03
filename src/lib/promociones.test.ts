import { describe, expect, it } from "vitest";
import { calculateEventPromotion } from "@/lib/promocion-bienvenida";
import { getPromotionPhase, readPromotionDraft, WELCOME_EVENT } from "@/lib/promociones";

describe("eventos de descuento", () => {
  it("incluye el último día completo en la zona horaria de Ecuador", () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ nombre: "Evento", porcentaje: "15.50", minimo: "0", tope: "", desde: "2026-12-05", hasta: "2026-12-06" })) {
      form.set(key, value);
    }
    expect(readPromotionDraft(form)).toMatchObject({
      startsAt: "2026-12-05T05:00:00.000Z", endsAt: "2026-12-07T05:00:00.000Z",
      percentage: 0.155, maximumDiscount: null, firstPurchaseOnly: false,
    });
    form.set("hasta", "2026-12-04");
    expect(readPromotionDraft(form)).toHaveProperty("error");
  });

  it("distingue una promoción vigente de una desactivada o terminada", () => {
    const during = new Date(WELCOME_EVENT.startsAt);
    expect(getPromotionPhase(WELCOME_EVENT, during)).toBe("activa");
    expect(getPromotionPhase({ ...WELCOME_EVENT, enabled: false }, during)).toBe("desactivada");
    expect(getPromotionPhase(WELCOME_EVENT, new Date(WELCOME_EVENT.endsAt))).toBe("finalizada");
  });

  it("calcula el descuento del evento y conserva la regla de ofertas", () => {
    const event = { ...WELCOME_EVENT, percentage: .15, minimumSubtotal: 0, maximumDiscount: null };
    expect(calculateEventPromotion({ event, subtotal: 80, available: true, hasExistingOffer: false }).discount).toBe(12);
    expect(calculateEventPromotion({ event, subtotal: 80, available: true, hasExistingOffer: true }).discount).toBe(0);
  });
});
