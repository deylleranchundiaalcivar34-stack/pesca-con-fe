import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROMOTION_SETUP_MESSAGE, WELCOME_EVENT } from "@/lib/promociones";
import { createPromotion } from "./acciones";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  insert: vi.fn(),
  readActive: vi.fn(),
  readConflict: vi.fn(),
  uploadImage: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/cloudinary", () => ({ deleteCloudinaryImage: vi.fn(), uploadProductImage: mocks.uploadImage }));
vi.mock("@/lib/supabase/admin-auth", () => ({ requireAdmin: async () => ({ supabase: { from: mocks.from } }) }));
vi.mock("@/lib/supabase/promociones", () => ({
  getAdminPromotionCreationStatus: mocks.readActive,
  isPromotionSchemaMissing: () => false,
  PROMOTION_CACHE_TAG: "promotion-events",
}));

function promotionDraft() {
  const form = new FormData();
  form.set("nombre", "Descuento de feria");
  form.set("porcentaje", "15");
  form.set("minimo", "0");
  form.set("tope", "");
  form.set("desde", "2027-02-15");
  form.set("hasta", "2027-02-16");
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    lt: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: mocks.readConflict,
    insert: mocks.insert,
  };
  mocks.from.mockReturnValue(query);
  mocks.readActive.mockResolvedValue({ available: true, active: null });
  mocks.readConflict.mockResolvedValue({ error: null, data: null });
  mocks.insert.mockResolvedValue({ error: null });
});

describe("crear una promoción", () => {
  it("bloquea la creación y nombra la promoción activa aunque las fechas sean futuras", async () => {
    mocks.readActive.mockResolvedValue({ available: true, active: WELCOME_EVENT });
    const form = promotionDraft();
    form.set("imagen", new File(["preview"], "imagen.png", { type: "image/png" }));

    await expect(createPromotion(form)).resolves.toHaveProperty("error", expect.stringContaining("«Bienvenida 10%» está activa hasta el 31 de diciembre de 2026"));
    expect(mocks.uploadImage).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("informa el nombre de la promoción programada que cruza las fechas sin pedir una imagen", async () => {
    mocks.readConflict.mockResolvedValue({ error: null, data: { nombre: "Temporada de pesca" } });

    await expect(createPromotion(promotionDraft())).resolves.toHaveProperty("error", expect.stringContaining("«Temporada de pesca»"));
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("bloquea el guardado si la base de datos todavía no admite promociones nuevas", async () => {
    mocks.readActive.mockResolvedValue({ available: false, active: null });

    await expect(createPromotion(promotionDraft())).resolves.toEqual({ error: PROMOTION_SETUP_MESSAGE });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("guarda una promoción cuando está habilitada la gestión y no hay conflictos", async () => {
    await expect(createPromotion(promotionDraft())).resolves.toHaveProperty("code", expect.stringMatching(/^EVENTO-/));
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Descuento de feria", porcentaje: 0.15 }));
  });
});
