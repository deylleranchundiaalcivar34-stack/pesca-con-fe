import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { revalidatePath } from "next/cache";
import { deleteCloudinaryImage, uploadProductImage } from "@/lib/cloudinary";
import { deleteProductPermanently, saveProduct } from "./acciones";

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

function prepararBase(opciones: {
  fallaVariante?: boolean;
  imagenAjena?: boolean;
  skuOcupado?: boolean;
  variantePropia?: boolean;
  productoOcupado?: "sku" | "slug";
  productoPropio?: boolean;
  colisionProducto?: "sku" | "slug";
  agrupacionAmbiente?: "para-rio" | "para-mar";
  atributoObligatorio?: boolean;
  imagenes?: Record<string, unknown>[];
  variantesGuardadas?: Record<string, unknown>[];
} = {}) {
  const llamadas: Llamada[] = [];
  const variantes: Record<string, unknown>[] = [...opciones.variantesGuardadas ?? []];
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
        if (tabla === "productos" && ["POST", "PATCH"].includes(metodo) && opciones.colisionProducto) {
          return new Response(JSON.stringify({ code: "23505", message: `duplicate key value violates unique constraint "productos_${opciones.colisionProducto}_key"` }), {
            status: 409, headers: { "Content-Type": "application/json" },
          });
        }
        let filas: Record<string, unknown>[] = [];
        if (tabla === "catalogo_nodos") {
          filas = [{ id: nodoId, parent_id: null, slug: "senuelos" }];
          if (opciones.agrupacionAmbiente) filas.push({ id: varianteId, parent_id: nodoId, slug: opciones.agrupacionAmbiente });
        }
        if (tabla === "marcas") filas = [{ id: nodoId, activa: true }];
        if (tabla === "categorias") filas = [{ id: nodoId }];
        if (tabla === "catalogo_atributos" && opciones.atributoObligatorio) {
          filas = [{ id: nodoId, catalogo_nodo_id: nodoId, obligatorio: true }];
        }
        if (tabla === "productos") {
          filas = [{ id: productoId }];
          if (metodo === "GET") {
            const campo = url.searchParams.has("sku") ? "sku" : "slug";
            filas = opciones.productoOcupado === campo || opciones.productoPropio
              ? [{ id: opciones.productoPropio ? productoId : nodoId, nombre: "Señuelo existente", sku: "PRUEBA-BASE", slug: "senuelo-de-prueba" }]
              : [];
          }
        }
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
        if (tabla === "producto_imagenes" && !opciones.imagenAjena) filas = opciones.imagenes ?? [{ id: imagenId }];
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
  vi.mocked(uploadProductImage).mockImplementation(async (file) => ({
    public_id: file.name, secure_url: `https://pruebas.local/${file.name}`, url: `https://pruebas.local/${file.name}`,
    resource_type: "image", bytes: file.size, width: 32, height: 32, format: "jpg", version: 1, signature: "prueba",
  } as Awaited<ReturnType<typeof uploadProductImage>>));
});

describe("guardado de productos y colores", () => {
  it("conserva el stock actualizado mientras una ficha estaba abierta", async () => {
    const llamadas = prepararBase({ variantesGuardadas: [{ id: varianteId, stock: 13 }] });
    const datos = formulario();
    datos.set("productId", productoId);
    datos.set("stockBaseline", JSON.stringify({ stock: 15, variants: [{ id: varianteId, stock: 15, isActive: true }] }));
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
    for (const tabla of ["productos", "producto_variantes"]) {
      const update = llamadas.find((call) => call.tabla === tabla && call.metodo === "PATCH");
      expect(update).toBeDefined();
      expect(update?.datos).not.toHaveProperty("stock");
    }
  });

  it("conserva un color guardado que no aparecía en una pestaña desactualizada", async () => {
    const llamadas = prepararBase({ variantesGuardadas: [{ id: nodoId }] });
    const datos = formulario(); datos.set("productId", productoId);
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
    expect(llamadas.some((call) => call.tabla === "producto_variantes" && call.metodo === "PATCH" && call.filtros.has("id") && call.filtros.get("id")?.includes(nodoId))).toBe(false);
  });

  it("desactiva solo los colores quitados expresamente y después de guardar los nuevos", async () => {
    const llamadas = prepararBase({ variantesGuardadas: [{ id: nodoId }] });
    const datos = formulario(); datos.set("productId", productoId); datos.set("removedVariantIds", JSON.stringify([nodoId]));
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
    const added = llamadas.findIndex((call) => call.tabla === "producto_variantes" && call.metodo === "POST");
    const removed = llamadas.findIndex((call) => call.tabla === "producto_variantes" && call.metodo === "PATCH" && call.filtros.get("id")?.includes(nodoId));
    expect(removed).toBeGreaterThan(added);
    expect(llamadas[removed].datos).toEqual({ activo: false });
  });

  it("conserva el color anterior cuando falla la creación de su reemplazo", async () => {
    const llamadas = prepararBase({ variantesGuardadas: [{ id: nodoId }], fallaVariante: true });
    const datos = formulario(); datos.set("productId", productoId); datos.set("removedVariantIds", JSON.stringify([nodoId]));
    const result = await saveProduct({ status: "idle", message: "" }, datos);
    expect(result.status).toBe("error");
    expect(llamadas.some((call) => call.tabla === "producto_variantes" && call.metodo === "PATCH")).toBe(false);
  });

  const foto = (index = 0) => new File([new Uint8Array([0xff, 0xd8, 0xff])], `color-${index}.jpg`, { type: "image/jpeg" });

  function formularioConFotoDeColor() {
    const datos = formulario();
    datos.append("images", foto());
    datos.set("newImageVariantIds", JSON.stringify([varianteId]));
    return datos;
  }

  it("rechaza un producto nuevo sin foto antes de crearlo", async () => {
    const llamadas = prepararBase();
    const resultado = await saveProduct({ status: "idle", message: "" }, formulario());
    expect(resultado).toMatchObject({ status: "error", message: "Agrega al menos una foto para crear el producto." });
    expect(resultado.productId).toBeUndefined();
    expect(llamadas.every(({ metodo }) => metodo === "GET")).toBe(true);
    expect(uploadProductImage).not.toHaveBeenCalled();
  });

  it.each(["price", "stock"])("rechaza el dato base vacío %s antes de crear un producto simple", async (campo) => {
    const llamadas = prepararBase();
    const datos = formulario();
    datos.set("variantMode", "options");
    datos.set("variants", "[]");
    datos.delete(campo);
    datos.append("images", foto());
    const resultado = await saveProduct({ status: "idle", message: "" }, datos);
    expect(resultado.message).toContain("Completa el precio y el stock");
    expect(llamadas.every(({ metodo }) => metodo === "GET")).toBe(true);
    expect(uploadProductImage).not.toHaveBeenCalled();
  });

  it("rechaza una variante incompleta antes de crear el producto base", async () => {
    const llamadas = prepararBase();
    const datos = formularioConFotoDeColor();
    const [variante] = JSON.parse(String(datos.get("variants")));
    datos.set("variants", JSON.stringify([{ ...variante, stock: null }]));
    const resultado = await saveProduct({ status: "idle", message: "" }, datos);
    expect(resultado.message).toContain("El stock de la opción 1 no es válido");
    expect(llamadas.every(({ metodo }) => metodo === "GET")).toBe(true);
    expect(uploadProductImage).not.toHaveBeenCalled();
  });

  it("rechaza una especificación exigida por la categoría antes de crear la ficha", async () => {
    const llamadas = prepararBase({ atributoObligatorio: true });
    const resultado = await saveProduct({ status: "idle", message: "" }, formularioConFotoDeColor());
    expect(resultado.message).toContain("Completa las características requeridas para esta categoría");
    expect(llamadas.every(({ metodo }) => metodo === "GET")).toBe(true);
    expect(uploadProductImage).not.toHaveBeenCalled();
  });

  it("permite crear un producto simple con stock cero y una foto principal", async () => {
    const llamadas = prepararBase();
    const datos = formulario();
    datos.set("variantMode", "options");
    datos.set("variants", "[]");
    datos.set("stock", "0");
    datos.append("images", foto());
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
    expect(llamadas.find(({ tabla, metodo }) => tabla === "productos" && metodo === "POST")?.datos).toMatchObject({ stock: 0 });
    expect(llamadas.find(({ tabla, metodo }) => tabla === "producto_imagenes" && metodo === "POST")?.datos).toMatchObject([
      { principal: true, alt: datos.get("name") },
    ]);
  });

  it.each([[20, 5], [24, 1]])("guarda %s fotos existentes más %s nuevas hasta completar 25", async (guardadas, nuevas) => {
    const llamadas = prepararBase({ imagenes: Array.from({ length: guardadas }, (_, index) => ({ id: `foto-${index}`, principal: index === 0 })) });
    const datos = formulario(); datos.set("productId", productoId); datos.set("variantMode", "options");
    for (let index = 0; index < nuevas; index++) datos.append("images", foto(index));
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
    expect(uploadProductImage).toHaveBeenCalledTimes(nuevas);
    expect(llamadas.find((call) => call.tabla === "producto_imagenes" && call.metodo === "POST")?.datos).toHaveLength(nuevas);
    expect((llamadas.find((call) => call.tabla === "producto_imagenes" && call.metodo === "POST")?.datos as { principal: boolean }[]).every((image) => !image.principal)).toBe(true);
    expect(llamadas.find((call) => call.tabla === "producto_imagenes" && call.metodo === "GET")?.filtros.get("activo")).toBe("eq.true");
  });

  it("rechaza la foto 26 antes de modificar el producto o subir archivos", async () => {
    const llamadas = prepararBase({ imagenes: Array.from({ length: 25 }, (_, index) => ({ id: `foto-${index}` })) });
    const datos = formulario(); datos.set("productId", productoId); datos.set("variantMode", "options"); datos.append("images", foto());
    const result = await saveProduct({ status: "idle", message: "" }, datos);
    expect(result.message).toContain("25 fotos guardadas");
    expect(result.message).toContain("26 en total");
    expect(uploadProductImage).not.toHaveBeenCalled();
    expect(llamadas.every((call) => call.metodo === "GET")).toBe(true);
  });

  it("avisa que el color ya tiene foto incluso si el editor anterior la ocultaba", async () => {
    const llamadas = prepararBase({ imagenes: [{ id: imagenId, variante_id: varianteId, color: "Azul", principal: false }] });
    const datos = formulario(); datos.set("productId", productoId); datos.append("images", foto());
    datos.set("newImageVariantIds", JSON.stringify([varianteId]));
    const result = await saveProduct({ status: "idle", message: "" }, datos);
    expect(result.message).toContain("Azul» ya tiene una foto guardada");
    expect(uploadProductImage).not.toHaveBeenCalled();
    expect(llamadas.every((call) => call.metodo === "GET")).toBe(true);
  });

  it("impide guardar una foto sin asociarla a un color de señuelo", async () => {
    const llamadas = prepararBase(); const datos = formulario(); datos.append("images", foto());
    const result = await saveProduct({ status: "idle", message: "" }, datos);
    expect(result.message).toContain("Selecciona el color de la foto 1");
    expect(uploadProductImage).not.toHaveBeenCalled();
    expect(llamadas.every((call) => call.metodo === "GET")).toBe(true);
  });

  it.each(["para-rio", "para-mar"] as const)("impide registrar un producto directamente en la agrupación %s", async (ambiente) => {
    const llamadas = prepararBase({ agrupacionAmbiente: ambiente });
    const datos = formulario();
    datos.set("catalogNodeId", varianteId);
    const resultado = await saveProduct({ status: "idle", message: "" }, datos);
    expect(resultado.message).toContain("se asignan automáticamente");
    expect(llamadas.every((llamada) => llamada.metodo === "GET")).toBe(true);
  });

  it("avisa qué producto ya tiene el SKU antes de modificar datos", async () => {
    const llamadas = prepararBase({ productoOcupado: "sku" });
    const resultado = await saveProduct({ status: "idle", message: "" }, formulario());
    expect(resultado.status).toBe("error");
    expect(resultado.message).toContain("PRUEBA-BASE");
    expect(resultado.message).toContain("Señuelo existente");
    expect(resultado.message).not.toContain("Referencia:");
    expect(llamadas.every((llamada) => llamada.metodo === "GET")).toBe(true);
  });

  it("explica que el nombre generó un enlace que ya está ocupado", async () => {
    const llamadas = prepararBase({ productoOcupado: "slug" });
    const resultado = await saveProduct({ status: "idle", message: "" }, formulario());
    expect(resultado.message).toContain("Señuelo existente");
    expect(resultado.message).toContain("mismo enlace");
    expect(resultado.message).not.toContain("Referencia:");
    expect(llamadas.every((llamada) => llamada.metodo === "GET")).toBe(true);
  });

  it("permite conservar el SKU y el enlace al editar el mismo producto", async () => {
    prepararBase({ productoPropio: true });
    const datos = formulario();
    datos.set("productId", productoId);
    await expect(saveProduct({ status: "idle", message: "" }, datos)).rejects.toThrow("REDIRECCIÓN AL LISTADO");
  });

  it.each(["sku", "slug"] as const)("explica una colisión concurrente de %s sin referencia técnica", async (campo) => {
    prepararBase({ colisionProducto: campo });
    const resultado = await saveProduct({ status: "idle", message: "" }, formularioConFotoDeColor());
    expect(resultado.status).toBe("error");
    expect(resultado.message).toContain(campo === "sku" ? "SKU" : "mismo enlace");
    expect(resultado.message).not.toContain("Referencia:");
    expect(resultado.productId).toBeUndefined();
  });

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
    const resultado = await saveProduct({ status: "idle", message: "" }, formularioConFotoDeColor());
    expect(resultado.status).toBe("error");
    expect(resultado.productId).toBe(productoId);
    expect(resultado.message).toContain("uno de sus SKU ya existe");
    expect(resultado.message).not.toContain("Referencia:");
  });

  it("el reintento actualiza el mismo producto en lugar de crear un duplicado", async () => {
    prepararBase({ fallaVariante: true });
    const datos = formularioConFotoDeColor();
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

function prepararEliminacion(respuesta: unknown, status = 200) {
  const consulta = vi.fn(async () => new Response(JSON.stringify(respuesta), {
    status,
    headers: { "Content-Type": "application/json" },
  }));
  const cliente = createClient("https://pruebas.supabase.co", "clave-de-prueba", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: consulta },
  });
  vi.mocked(requireAdmin).mockResolvedValue({
    supabase: cliente, userId: usuarioId, role: "dueno", aal: "aal2",
  });
  return consulta;
}

function confirmacionDeBorrado() {
  const datos = new FormData();
  datos.set("id", productoId);
  datos.set("confirmation", "ELIMINAR");
  return datos;
}

describe("eliminación definitiva con resultados claros", () => {
  it("exige la palabra de confirmación en el servidor antes de consultar el borrado", async () => {
    const consulta = prepararEliminacion({ status: "deleted" });
    const datos = confirmacionDeBorrado();
    datos.set("confirmation", "");
    const resultado = await deleteProductPermanently(datos);
    expect(resultado.reason).toBe("confirmation");
    expect(consulta).not.toHaveBeenCalled();
  });

  it.each([
    ["active", "Desactiva el producto"],
    ["order_history", "pedido de un cliente"],
    ["sale_history", "venta del local"],
    ["active_reservation", "compra en curso"],
    ["not_found", "ya no existe"],
  ])("explica el impedimento %s sin mostrar solo una referencia", async (estado, mensaje) => {
    prepararEliminacion({ status: estado });
    const resultado = await deleteProductPermanently(confirmacionDeBorrado());
    expect(resultado.status).toBe("error");
    expect(resultado.reason).toBe(estado);
    expect(resultado.message).toContain(mensaje);
    expect(resultado.message).not.toContain("Referencia:");
    expect(deleteCloudinaryImage).not.toHaveBeenCalled();
  });

  it("distingue un fallo de configuración de un producto con dependencias", async () => {
    prepararEliminacion({ code: "42P01", message: 'relation "public.venta_fisica_items" does not exist' }, 400);
    const resultado = await deleteProductPermanently(confirmacionDeBorrado());
    expect(resultado.reason).toBe("configuration");
    expect(resultado.message).toContain("configuración");
    expect(resultado.message).not.toContain("Referencia:");
  });

  it("mantiene la protección si una relación de la base impide el borrado", async () => {
    prepararEliminacion({ code: "23503", message: "foreign key violation" }, 409);
    const resultado = await deleteProductPermanently(confirmacionDeBorrado());
    expect(resultado.reason).toBe("dependencies");
    expect(resultado.message).toContain("asociado a otros registros");
  });

  it("confirma el borrado y limpia únicamente las imágenes devueltas por la base", async () => {
    prepararEliminacion({ status: "deleted", cloudinary_public_ids: ["producto/imagen-1", null, ""] });
    const resultado = await deleteProductPermanently(confirmacionDeBorrado());
    expect(resultado.status).toBe("success");
    expect(resultado.reason).toBe("deleted");
    expect(resultado.message).toContain("no tenía pedidos");
    expect(deleteCloudinaryImage).toHaveBeenCalledExactlyOnceWith("producto/imagen-1");
  });

  it("no informa un fallo de borrado si el registro se eliminó pero falló la actualización del listado", async () => {
    prepararEliminacion({ status: "deleted", cloudinary_public_ids: [] });
    vi.mocked(revalidatePath).mockImplementationOnce(() => { throw new Error("Fallo de caché"); });
    const resultado = await deleteProductPermanently(confirmacionDeBorrado());
    expect(resultado.status).toBe("warning");
    expect(resultado.reason).toBe("deleted");
    expect(resultado.message).toContain("se eliminó correctamente");
  });
});
