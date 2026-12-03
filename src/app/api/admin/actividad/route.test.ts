import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { readAdminActivity, requireAdmin } = vi.hoisted(() => ({
  readAdminActivity: vi.fn(),
  requireAdmin: vi.fn(),
}));
vi.mock("@/lib/supabase/actividad-admin", () => ({ readAdminActivity }));
vi.mock("@/lib/supabase/admin-auth", () => ({ requireAdmin }));

const userId = "11111111-1111-4111-8111-111111111111";
const memberId = "22222222-2222-4222-8222-222222222222";
const supabase = {};
const emptyPage = { page: 1, pageCount: 1, first: 0, last: 0, offset: 0, total: 0, items: [] };

function request(query = "") {
  return new Request(`http://localhost/api/admin/actividad${query ? `?${query}` : ""}`);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-03T19:00:00.000Z"));
  readAdminActivity.mockResolvedValue({ ...emptyPage, error: null });
});

afterEach(() => vi.useRealTimers());

describe("historial de una cuenta administrativa", () => {
  it("rechaza una sesión no autorizada sin consultar el historial", async () => {
    requireAdmin.mockRejectedValue(new Error("Se requiere verificación en dos pasos."));
    const response = await GET(request());
    expect(response.status).toBe(403);
    expect(readAdminActivity).not.toHaveBeenCalled();
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("limita al administrador a su propia cuenta", async () => {
    requireAdmin.mockResolvedValue({ supabase, role: "admin", userId });
    expect((await GET(request(`persona=${memberId}`))).status).toBe(403);
    expect(readAdminActivity).not.toHaveBeenCalled();
    expect((await GET(request("dias=7"))).status).toBe(200);
    expect(readAdminActivity).toHaveBeenCalledWith(supabase, {
      canViewTeam: false, memberId: userId, page: 1, since: "2026-11-26T19:00:00.000Z",
    });
  });

  it("permite al dueño consultar la cuenta elegida con un máximo de 90 días", async () => {
    requireAdmin.mockResolvedValue({ supabase, role: "dueno", userId });
    const response = await GET(request(`persona=${memberId}&dias=365&pagina=2`));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(emptyPage);
    expect(readAdminActivity).toHaveBeenCalledWith(supabase, {
      canViewTeam: true, memberId, page: 2, since: "2026-09-04T19:00:00.000Z",
    });
  });
});
