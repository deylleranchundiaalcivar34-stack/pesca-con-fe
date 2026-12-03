import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminInvitation, revokeAdminInvitation, retireAdminAccess } from "./acciones";
import { activateAdminAccess } from "@/app/mi-cuenta/activar-acceso";

const { rpc, origin, authUser, admin, redirect } = vi.hoisted(() => ({ rpc: vi.fn(), origin: vi.fn(), authUser: vi.fn(), admin: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(`REDIRECT:${path}`); }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin-auth", () => ({ requireAdmin: admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: (name: string, args: unknown) => name === "es_cuenta_google_cliente" ? origin() : rpc(name, args), auth: { getUser: authUser } }) }));
vi.mock("@/lib/safe-server-error", () => ({ reportServerError: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect }));

const code = "PCF-01234567-89ABCDEF-01234567-89ABCDEF";
function form(name: string, value: string) { const data = new FormData(); data.set(name, value); return data; }
beforeEach(() => {
  vi.clearAllMocks();
  admin.mockResolvedValue({ supabase: { rpc } });
  authUser.mockResolvedValue({ data: { user: { id: "cliente" } } });
  rpc.mockResolvedValue({ data: null, error: null });
  origin.mockResolvedValue({ data: false, error: null });
});

describe("retirar acceso administrativo", () => {
  const target = "11111111-1111-4111-8111-111111111111";

  it("exige permiso de dueño antes de intentar el retiro", async () => {
    admin.mockRejectedValueOnce(new Error("No autorizado"));
    await expect(retireAdminAccess({}, form("usuario", target))).rejects.toThrow("No autorizado");
    expect(admin).toHaveBeenCalledWith("roles.manage");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rechaza una cuenta inválida sin consultar la base", async () => {
    expect((await retireAdminAccess({}, form("usuario", "invalido"))).message).toContain("identificar");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("protege la cuenta del propio dueño", async () => {
    admin.mockResolvedValueOnce({ supabase: { rpc }, userId: target });
    expect((await retireAdminAccess({}, form("usuario", target))).message).toContain("protegida");
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([["retirado", "acceso_retirado"], ["ya_retirado", "ya_retirado"]])("refleja el resultado %s", async (data, result) => {
    rpc.mockResolvedValueOnce({ data, error: null });
    await expect(retireAdminAccess({}, form("usuario", target))).rejects.toThrow(`REDIRECT:/admin/accesos?resultado=${result}`);
    expect(rpc).toHaveBeenCalledWith("retirar_acceso_admin", { usuario_input: target });
  });

  it("explica que otro dueño está protegido", async () => {
    rpc.mockResolvedValueOnce({ data: "cuenta_protegida", error: null });
    expect((await retireAdminAccess({}, form("usuario", target))).message).toContain("cuentas de dueño");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("no informa éxito cuando la base devuelve un error", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "No disponible" } });
    expect((await retireAdminAccess({}, form("usuario", target))).message).toContain("No pudimos retirar");
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("invitaciones administrativas", () => {
  it("informa al dueño cuando el destinatario es una cuenta de Google", async () => {
    rpc.mockResolvedValueOnce({ data: { resultado: "cuenta_google" }, error: null });
    expect((await createAdminInvitation({}, form("correo", "cliente@example.com"))).message).toContain("creada con Google");
  });

  it("bloquea el canje de una cuenta de Google antes de enviar su código", async () => {
    origin.mockResolvedValueOnce({ data: true, error: null });
    expect((await activateAdminAccess({}, form("codigo", code))).message).toContain("perfil de cliente");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("no habilita el canje si no se puede verificar el origen", async () => {
    origin.mockResolvedValueOnce({ data: null, error: { message: "Sin conexión" } });
    expect((await activateAdminAccess({}, form("codigo", code))).message).toContain("comprobar tu cuenta");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("exige permiso para gestionar accesos antes de generar un código", async () => {
    admin.mockRejectedValueOnce(new Error("No autorizado"));
    await expect(createAdminInvitation({}, form("correo", "cliente@example.com"))).rejects.toThrow("No autorizado");
    expect(admin).toHaveBeenCalledWith("roles.manage");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("normaliza el correo y devuelve el código solamente a quien lo genera", async () => {
    rpc.mockResolvedValueOnce({ data: { resultado: "creada", correo: "cliente@example.com", codigo: code, vence_en: "2026-12-05T00:00:00Z" }, error: null });
    const result = await createAdminInvitation({}, form("correo", " CLIENTE@example.com "));
    expect(rpc).toHaveBeenCalledWith("crear_invitacion_admin", { correo_input: "cliente@example.com" });
    expect(result.code).toBe(code);
    expect(result.email).toBe("cliente@example.com");
  });

  it("no emite una invitación con un correo inválido", async () => {
    expect((await createAdminInvitation({}, form("correo", "correo-incompleto"))).message).toContain("correo válido");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("no presenta un código anterior como si fuera nuevo cuando falla la emisión", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Error interno" } });
    const result = await createAdminInvitation({ code }, form("correo", "cliente@example.com"));
    expect(result.code).toBeUndefined();
    expect(result.message).toContain("No pudimos generar");
  });

  it("no canjea un código incompleto", async () => {
    expect((await activateAdminAccess({}, form("codigo", "123456"))).message).toContain("completo");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("pide iniciar sesión antes de canjear", async () => {
    authUser.mockResolvedValueOnce({ data: { user: null } });
    await expect(activateAdminAccess({}, form("codigo", code))).rejects.toThrow("REDIRECT:/login");
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(["activada", "ya_tiene_acceso"])("lleva a verificar 2FA después del resultado %s", async (data) => {
    rpc.mockResolvedValueOnce({ data, error: null });
    await expect(activateAdminAccess({}, form("codigo", code))).rejects.toThrow("REDIRECT:/admin/seguridad?next=/admin");
    expect(rpc).toHaveBeenCalledWith("canjear_invitacion_admin", { codigo_input: code });
  });

  it.each([
    ["codigo_vencido", "venció"], ["codigo_no_valido", "esta cuenta"],
    ["acceso_inactivo", "inactivo"], ["correo_sin_confirmar", "Confirma tu correo"],
  ])("explica el rechazo %s sin redirigir al panel", async (data, message) => {
    rpc.mockResolvedValueOnce({ data, error: null });
    expect((await activateAdminAccess({}, form("codigo", code))).message).toContain(message);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("protege la cancelación con el mismo permiso del dueño", async () => {
    rpc.mockResolvedValueOnce({ data: "revocada", error: null });
    const id = "11111111-1111-4111-8111-111111111111";
    await expect(revokeAdminInvitation(form("invitacion", id))).rejects.toThrow("REDIRECT:/admin/accesos?resultado=revocada");
    expect(admin).toHaveBeenCalledWith("roles.manage");
    expect(rpc).toHaveBeenCalledWith("revocar_invitacion_admin", { invitacion_input: id });
  });
});
