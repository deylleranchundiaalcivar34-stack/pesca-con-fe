import type { User } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { getPublicUserSummary } from "./usuario";

function userWithMetadata(metadata: Record<string, unknown>) {
  return { id: "cliente", email: "cliente@example.com", user_metadata: metadata } as User;
}

describe("perfil de Google", () => {
  it("usa nombre, apellido y foto sin pedir cédula, teléfono ni contraseña local", () => {
    expect(getPublicUserSummary(userWithMetadata({
      given_name: "Ana", family_name: "Pérez", name: "Ana Pérez",
      picture: "https://lh3.googleusercontent.com/foto",
      role: "admin", isAdmin: true,
    }))).toMatchObject({
      firstName: "Ana", lastName: "Pérez", fullName: "Ana Pérez",
      avatarUrl: "https://lh3.googleusercontent.com/foto",
      cedula: undefined, phone: undefined,
    });
    expect(getPublicUserSummary(userWithMetadata({ role: "admin" })).isAdmin).toBeUndefined();
  });

  it("admite un nombre completo cuando el proveedor no lo entrega separado", () => {
    const summary = getPublicUserSummary(userWithMetadata({ full_name: "Ana María Pérez" }));
    expect(summary.firstName).toBe("Ana");
    expect(summary.lastName).toBe("María Pérez");
  });

  it("respeta el nombre editado por el cliente", () => {
    const summary = getPublicUserSummary(userWithMetadata({ name: "Nombre Google" }), {
      id: "cliente", firstName: "Ana María", lastName: "Pérez", fullName: "Ana María Pérez", email: "cliente@example.com",
    });
    expect(summary.firstName).toBe("Ana María");
    expect(summary.fullName).toBe("Ana María Pérez");
  });

  it.each(["javascript:alert(1)", "http://lh3.googleusercontent.com/foto", "https://lh3.googleusercontent.com.ajeno.example/foto", "https://otro.example/foto"]) (
    "descarta la foto no autorizada %s", (avatar_url) => {
      expect(getPublicUserSummary(userWithMetadata({ avatar_url })).avatarUrl).toBeUndefined();
    },
  );
});
