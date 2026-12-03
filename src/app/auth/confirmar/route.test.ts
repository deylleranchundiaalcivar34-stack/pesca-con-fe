import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

const { exchange } = vi.hoisted(() => ({ exchange: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { exchangeCodeForSession: exchange } }) }));
beforeEach(() => exchange.mockReset().mockResolvedValue({ error: null }));

function request(query: string) {
  return new NextRequest(`https://pescaconfe.com/auth/confirmar?${query}`);
}

describe("retorno de Google y confirmación de correo", () => {
  it("el acceso con Google vuelve al perfil cliente si el destino solicitado era administrativo", async () => {
    const response = await GET(request("code=prueba&proveedor=google&siguiente=%2Fadmin%2Fproductos"));
    expect(response.headers.get("location")).toBe("https://pescaconfe.com/mi-cuenta?seccion=perfil");
  });
  it("canjea el código PKCE y devuelve al cliente al pedido", async () => {
    const response = await GET(request("code=prueba&proveedor=google&siguiente=%2Fcheckout"));
    expect(exchange).toHaveBeenCalledWith("prueba");
    expect(response.headers.get("location")).toBe("https://pescaconfe.com/checkout");
  });

  it("no convierte un acceso de Google en una confirmación de correo local", async () => {
    const response = await GET(request("code=prueba&proveedor=google"));
    expect(response.headers.get("location")).toBe("https://pescaconfe.com/mi-cuenta?seccion=perfil");
  });

  it("descarta un retorno externo después de confirmar el correo", async () => {
    const response = await GET(request("code=prueba&siguiente=https%3A%2F%2Fajeno.example"));
    expect(response.headers.get("location")).toBe("https://pescaconfe.com/mi-cuenta?seccion=perfil&correo=confirmado");
  });

  it("informa del acceso cancelado con Google sin intentar crear sesión", async () => {
    const response = await GET(request("proveedor=google&error=access_denied"));
    expect(exchange).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("https://pescaconfe.com/login?error=google");
  });

  it("informa de un código vencido sin dejar una sesión válida", async () => {
    exchange.mockResolvedValueOnce({ error: { message: "Code expired" } });
    const response = await GET(request("code=vencido"));
    expect(response.headers.get("location")).toBe("https://pescaconfe.com/login?error=confirmacion");
  });
});
