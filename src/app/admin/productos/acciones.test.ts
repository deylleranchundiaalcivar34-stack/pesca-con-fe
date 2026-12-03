import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { saveProduct } from "./acciones";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin-auth", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/cloudinary", () => ({
  deleteCloudinaryImage: vi.fn(),
  uploadProductImage: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => { throw new Error("REDIRECCIÓN AL LISTADO"); }),
}));

const productoId = "11111111-1111-4111-8111-111111111111";
const varianteId = "22222222-2222-4222-8222-222222222222";
const nodoId = "33333333-3333-4333-8333-333333333333";
const imagenId = "44444444-4444-4444-8444-444444444444";
const usuarioId = "55555555-5555-4555-8555-555555555555";

type Llamada = { tabla: string; metodo: string; datos: unknown; filtros: URLSearchParams };

function prepararBase(opciones: { fallaVariante?: boolean; imagenAjena?: boolean; skuOcupado?: boolean; variantePropia?: boolean } = {}) {
  const llamadas: Llamada[] = [];
  const variantes: Record<string, unknown>[] = [];
  const cliente = createClient("https://pruebas.supabase.co", "clave-de-prueba", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const tabla = url.pathname.split("/").at(-1)!;
        const metodo = init?.method ?? "GET";
        const datos = typeof init?.body === "string" ? JSON.parse(init.body) : null;
        llamadas.push({ tabla, metodo, datos, filtros: url.searchParams });
        if (tabla === "producto_variantes" && metodo === "POST" && opciones.fallaVariante) {
          return new Response(JSON.stringify({ code: "23505", message: 'duplicate key value violates unique constraint "producto_variantes_sku_unique"' }), {
            status: 409,
            headers: { "Content-Type": "application/json" },
          });
        }
        let filas: Record<string, unknown>[] = [];
        if (tabla === "catalogo_nodos") filas = [{ id: nodoId, parent_id: null, slug: "senuelos" }];
        if (tabla === "marcas") filas = [{ id: nodoId, activa: true }];
        if (tabla === "categorias") filas = [{ id: nodoId }];
        if (tabla === "productos") filas = [{ id: productoId }];
        if (tabla === "producto_variantes") {
          if (metodo === "POST") variantes.push(...datos);
          filas = variantes;
          if (metodo === "GET" && url.searchParams.has("sku") && (opciones.skuOcupado || opciones.variantePropia)) {
            filas = [{
              id: opciones.variantePropia ? varianteId : nodoId,
              producto_id: opciones.variantePropia ? productoId : nodoId,
              nombre: "Azul", sku: "PRUEBA-AZUL", producto: { nombre: "Otro señuelo" },
            }];
          }
        }
        if (tabla === "producto_imagenes" && !opciones.imagenAjena) filas = [{ id: imagenId }];
        const headers = new Headers(init?.headers);
        const respuesta = headers.get("Accept")?.includes("vnd.pgrst.object")
          ? filas[0] ?? null
          : filas;
        return new Response(JSON.stringify(respuesta), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  });
  vi.mocked(requireAdmin).mockResolvedValue({
    supabase: cliente, userId: usuarioId, role: "dueno", aal: "aal2",
  });
  return llamadas;
}

function formulario() {
  const datos = new FormData();
  for (const [clave, valor] of Object.entries({
    productId: "", name: "Señuelo de prueba", slug: "senuelo-de-prueba", sku: "PRUEBA-BASE",
    description: "Producto usado solo en pruebas automáticas.", brand: "DUO",
    catalogNodeId: nodoId, categorySlug: "senuelos", subcategorySlug: "", variantMode: "color",
    price: "12", stock: "15", isActive: "on", attributes: "[]",
    variants: JSON.stringify([{ id: varianteId, name: "Azul", sku: "PRUEBA-AZUL", price: 12,
      stock: 15, attributes: { color: "Azul" }, isActive: true }]),
  })) datos.set(clave, valor);
  return datos;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("guardado de productos y colores", () => {
  it("informa qué SKU está ocupado antes de crear el producto base", async () => {
    const llamadas = prepararBase({ skuOcupado: true });
    const resultado = await saveProduct({ status: "idle", message: "" }, formulario());
    expect(resultado.message).toContain("PRUEBA-AZUL");
    expect(resultado.message).toContain("Otro señuelo");
    expect(resultado.productId).toBeUndefined();
    expect(llamadas.some((llamada) => llamada.metodo === "POST" || llamada.metodo === "PATCH")).toBe(false);
  });

  it("detecta SKU repetidos dentro de un mismo formulario antes de guardar datos", async () => {
    const llamadas = prepararBase();
    const datos = formulario();
    const variantes = JSON.parse(String(datos.get("variants")));
    datos.set("variants", JSON.stringify([...variantes, { ...variantes[0], id: nodoId, name: "Rojo" }]));
    const resultado = await saveProduct({ status: "idle", message: "" }, datos);
    expect(resultado.message).toContain("repetido entre las opciones");
    expect(llamadas.some((llamada) => llamada.metodo === "POST" || llamada.metodo === "PATCH")).toBe(false);
  });

  it("permite conservar el SKU al editar la misma variante", async () => {
    prepararBase({ variantePropia: true });
    const datos = formulario();
    datos.set("productId", productoId);
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
  });

  it("conserva el producto creado cuando falla el guardado de sus variantes", async () => {
    prepararBase({ fallaVariante: true });
    const resultado = await saveProduct({ status: "idle", message: "" }, formulario());
    expect(resultado.status).toBe("error");
    expect(resultado.productId).toBe(productoId);
    expect(resultado.message).toContain("uno de sus SKU ya existe");
    expect(resultado.message).not.toContain("Referencia:");
  });

  it("el reintento actualiza el mismo producto en lugar de crear un duplicado", async () => {
    prepararBase({ fallaVariante: true });
    const datos = formulario();
    const resultado = await saveProduct({ status: "idle", message: "" }, datos);
    datos.set("productId", resultado.productId!);
    const llamadas = prepararBase();
    await expect(saveProduct(resultado, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
    expect(llamadas.filter((llamada) => llamada.tabla === "productos" && llamada.metodo === "POST")).toHaveLength(0);
    expect(llamadas.some((llamada) => llamada.tabla === "productos" && llamada.metodo === "PATCH")).toBe(true);
  });

  it("crea el color nuevo antes de asociarlo con una imagen existente", async () => {
    const llamadas = prepararBase();
    const datos = formulario();
    datos.set("productId", productoId);
    datos.set("existingImageVariants", JSON.stringify([{ imageId: imagenId, variantId: varianteId }]));
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
    const insercion = llamadas.findIndex((llamada) => llamada.tabla === "producto_variantes" && llamada.metodo === "POST");
    const asociacion = llamadas.findIndex((llamada) => llamada.tabla === "producto_imagenes" && llamada.metodo === "PATCH");
    expect(insercion).toBeGreaterThan(-1);
    expect(asociacion).toBeGreaterThan(insercion);
    expect(llamadas[asociacion].datos).toMatchObject({ variante_id: varianteId, color: "Azul" });
    expect(llamadas[asociacion].filtros.get("producto_id")).toBe("eq." + productoId);
  });

  it("rechaza asociar una imagen de otro producto aunque el color sea válido", async () => {
    prepararBase({ imagenAjena: true });
    const datos = formulario();
    datos.set("productId", productoId);
    datos.set("existingImageVariants", JSON.stringify([{ imageId: imagenId, variantId: varianteId }]));
    const resultado = await saveProduct({ status: "idle", message: "" }, datos);
    expect(resultado.status).toBe("error");
    expect(resultado.message).toContain("No se pudo relacionar la imagen con el color");
  });
});
