import { describe, expect, it } from "vitest";
import { getLureEnvironments, getLureTechniques } from "./clasificacion-senuelos";
import { getProductCatalogPathKeys, matchesProductSearch } from "./busqueda-productos";
import { productBelongsToCatalogLanding } from "./productos-por-clasificacion";
import { buildCatalogFilterOptions } from "./facetas-productos";
import type { CatalogNode, Product } from "@/types/producto";

function producto(technique: string, overrides: Partial<Product> = {}): Product {
  return {
    id: technique, name: "Modelo de señuelo", slug: "modelo-" + technique, sku: technique,
    brand: "DUO", category: "Señuelos", categorySlug: "senuelos",
    subcategory: technique, subcategorySlug: technique,
    catalogPath: [{ name: "Señuelos", slug: "senuelos", level: "Categoría" }, { name: technique, slug: technique, level: "Clasificación" }],
    price: 12, stock: 1, description: "", features: [], attributes: {}, images: [], variants: [],
    mainImage: "", imageAlt: "", isFeatured: false, isActive: true, ...overrides,
  };
}

function nodo(slug: string, children: CatalogNode[] = []): CatalogNode {
  return { id: slug, parentId: null, name: slug, slug, level: "Clasificación", description: "", image: null, isActive: true, sortOrder: 1, children };
}

describe("agrupación de señuelos por ambiente", () => {
  it.each([
    ["spinning", "para-rio", "para-mar"],
    ["casting", "para-rio", "para-mar"],
    ["jigging", "para-mar", "para-rio"],
    ["trolling", "para-mar", "para-rio"],
  ])("asocia %s con %s en la landing, los filtros y el buscador", (tecnica, ambiente, otroAmbiente) => {
    const product = producto(tecnica);
    expect(getLureEnvironments(product)).toEqual([ambiente]);
    const selected = [{ name: "Señuelos", slug: "senuelos", level: "Categoría" }, { name: ambiente, slug: ambiente, level: "Agrupación" }];
    expect(productBelongsToCatalogLanding(product, selected)).toBe(true);
    expect(productBelongsToCatalogLanding(product, [selected[0], { ...selected[1], slug: otroAmbiente }])).toBe(false);
    expect(getProductCatalogPathKeys(product)).toContain("senuelos/" + ambiente);
    expect(getProductCatalogPathKeys(product)).not.toContain("senuelos/" + otroAmbiente);
    expect(matchesProductSearch(ambiente === "para-rio" ? "señuelos para río" : "señuelos para mar", product)).toBe(true);
  });

  it("incluye los curricanes y jigs antiguos en su técnica sin mover registros", () => {
    const currican = producto("para-mar", { catalogPath: [{ name: "Señuelos", slug: "senuelos", level: "Categoría" }, { name: "Para mar", slug: "para-mar", level: "Clasificación" }, { name: "Curricanes", slug: "curricanes", level: "Subclasificación" }] });
    expect(getLureTechniques(currican)).toEqual(["trolling"]);
    expect(getProductCatalogPathKeys(currican)).toContain("senuelos/trolling");
    expect(getLureEnvironments(currican)).toEqual(["para-mar"]);
  });

  it("la clasificación directa prevalece sobre atributos antiguos contradictorios", () => {
    expect(getLureEnvironments(producto("spinning", { attributes: { tecnica: "Trolling" } }))).toEqual(["para-rio"]);
  });

  it("no asocia cañas ni accesorios sin técnica a las agrupaciones de señuelos", () => {
    expect(getLureEnvironments(producto("spinning", { categorySlug: "canas", catalogPath: [{ name: "Cañas", slug: "canas", level: "Categoría" }, { name: "Spinning", slug: "spinning", level: "Clasificación" }] }))).toEqual([]);
    expect(getLureEnvironments(producto("accesorios-para-senuelos"))).toEqual([]);
  });

  it("no incluye accesorios por una coincidencia parcial con el nombre Azul Marino", () => {
    const accessory = producto("accesorios-para-senuelos", { name: "Falda de Silicona para Señuelo de Curricán Azul Marino" });
    expect(matchesProductSearch("para mar", accessory)).toBe(false);
    expect(matchesProductSearch("señuelos para mar", accessory)).toBe(false);
    expect(matchesProductSearch("azul marino", accessory)).toBe(true);
  });

  it("los conteos de filtros incluyen las asociaciones calculadas una sola vez", () => {
    const options = buildCatalogFilterOptions([nodo("senuelos", [nodo("para-rio"), nodo("para-mar"), nodo("spinning"), nodo("jigging")])], [producto("spinning"), producto("casting"), producto("jigging"), producto("trolling")]);
    expect(options[0].count).toBe(4);
    expect(options[0].children?.find((child) => child.value === "senuelos/para-rio")?.count).toBe(2);
    expect(options[0].children?.find((child) => child.value === "senuelos/para-mar")?.count).toBe(2);
  });

  it("no incluye un producto desactivado en una landing de ambiente", () => {
    expect(productBelongsToCatalogLanding(producto("spinning", { isActive: false }), [{ name: "Señuelos", slug: "senuelos", level: "Categoría" }, { name: "Para río", slug: "para-rio", level: "Agrupación" }])).toBe(false);
  });
});
