import { afterEach, describe, expect, it, vi } from "vitest";
import { isGoogleAuthEnabled } from "./proveedores-auth";

vi.mock("server-only", () => ({}));
vi.mock("./env", () => ({ getSupabaseEnv: () => ({ supabaseUrl: "https://proyecto.supabase.co", supabasePublishableKey: "clave-publica" }) }));
afterEach(() => vi.unstubAllGlobals());

describe("disponibilidad del acceso con Google", () => {
  it("lo muestra únicamente cuando Auth lo tiene habilitado", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ external: { google: true } }))));
    expect(await isGoogleAuthEnabled()).toBe(true);
  });

  it.each([false, "true", undefined])("oculta un proveedor no habilitado (%s)", async (google) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ external: { google } }))));
    expect(await isGoogleAuthEnabled()).toBe(false);
  });

  it("mantiene el acceso por correo si no se pueden consultar los proveedores", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Sin conexión")));
    expect(await isGoogleAuthEnabled()).toBe(false);
  });
});
