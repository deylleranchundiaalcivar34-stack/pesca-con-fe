import { describe, expect, it } from "vitest";
import { getAuthCallbackUrl, getAuthDestination } from "./autenticacion";

describe("retorno tras autenticar", () => {
  it.each(["https://ajeno.example", "//ajeno.example", "/administrador", "/admin\\\\ajeno.example", "/auth/confirmar"]) (
    "descarta el destino no autorizado %s", (path) => {
      expect(getAuthDestination(path)).toBe("/mi-cuenta?seccion=perfil");
    },
  );

  it.each(["/checkout", "/admin", "/admin/productos", "/preguntas-frecuentes#hacer-pregunta"]) (
    "conserva el destino interno %s", (path) => {
      expect(getAuthDestination(path)).toBe(path);
    },
  );

  it("distingue Google del enlace de correo y conserva el destino de compra", () => {
    const callback = new URL(getAuthCallbackUrl("http://localhost:3000", "/checkout", true));
    expect(callback.pathname).toBe("/auth/confirmar");
    expect(callback.searchParams.get("proveedor")).toBe("google");
    expect(callback.searchParams.get("siguiente")).toBe("/checkout");
    expect(new URL(getAuthCallbackUrl("https://pescaconfe.com", "/")).search).toBe("");
  });
});
