import { describe, expect, it } from "vitest";
import { getProductFormCatalog, normalizeCatalogCategories, normalizeCatalogNavigation, normalizeProductCatalogPath } from "./estructura-catalogo";
import type { CatalogNode } from "@/types/producto";

function nodo(slug: string, children: CatalogNode[] = []): CatalogNode {
  return { id: "id-" + slug, parentId: null, name: slug, slug, level: "Clasificación", description: "", image: null, isActive: true, sortOrder: 1, children };
}

describe("estructura del catálogo para registrar productos", () => {
  it("cambia Popping por Jigging en cañas conservando el identificador", () => {
    const original = [nodo("canas", [nodo("popping")])];
    const normalized = normalizeCatalogNavigation(original);
    expect(normalized[0].children[0]).toMatchObject({ id: "id-popping", slug: "jigging", name: "Jigging" });
    expect(original[0].children[0].slug).toBe("popping");
    expect(normalizeProductCatalogPath([{ name: "Cañas", slug: "canas", level: "Categoría" }, { id: "id-popping", name: "Popping", slug: "popping", level: "Clasificación" }])[1].slug).toBe("jigging");
  });

  it("el editor muestra técnicas y conserva los curricanes bajo Trolling", () => {
    const original = [nodo("senuelos", [nodo("para-rio"), nodo("para-mar", [nodo("curricanes"), nodo("jigs", [nodo("slow-jig")])]), nodo("spinning"), nodo("casting"), nodo("jigging"), nodo("trolling"), nodo("accesorios-para-senuelos")])];
    const editor = getProductFormCatalog(original)[0];
    expect(editor.children.map((node) => node.slug)).toEqual(["spinning", "casting", "jigging", "trolling", "accesorios-para-senuelos"]);
    expect(editor.children.find((node) => node.slug === "trolling")?.children[0]).toMatchObject({ id: "id-curricanes", parentId: "id-trolling" });
    expect(editor.children.find((node) => node.slug === "jigging")?.children[0].children[0].slug).toBe("slow-jig");
    expect(original[0].children[1].children[0].parentId).toBeNull();
  });

  it("muestra Fluorocarbono en Líneas y Aparejos y conserva el vínculo de los productos", () => {
    const leaders = { ...nodo("leaders"), description: "Nuestros Leaders", landingTitle: "Leaders de pesca" };
    const root = nodo("lineas-y-aparejos", [leaders]);
    const normalized = getProductFormCatalog([root, nodo("otras", [leaders])]);
    expect(normalized[0].children[0]).toMatchObject({
      id: "id-leaders", slug: "fluorocarbono", name: "Fluorocarbono",
      description: "Nuestros Fluorocarbono", landingTitle: "Fluorocarbono de pesca",
    });
    expect(normalized[1].children[0].slug).toBe("leaders");
    expect(normalizeProductCatalogPath([root, leaders])[1]).toMatchObject({
      id: "id-leaders", slug: "fluorocarbono",
    });
    expect(normalizeCatalogCategories([{
      name: "Líneas y Aparejos", slug: root.slug, description: "", image: "", subcategories: [leaders],
    }])[0].subcategories[0].name).toBe("Fluorocarbono");
  });
});
