import type { CatalogNode, CatalogPathItem, ProductCategory } from "@/types/producto";

export function normalizeRodCatalogText(text: string) {
  return text.replace(/popping/gi, "Jigging");
}

export function normalizeProductCatalogPath(path: CatalogPathItem[]) {
  return path[0]?.slug !== "canas" ? path : path.map((node, index) => index === 1 && node.slug === "popping"
    ? { ...node, name: "Jigging", slug: "jigging" } : node);
}

// Conserva el identificador guardado para que los productos sigan relacionados
// al sustituir la clasificación de cañas Popping por Jigging.
export function normalizeCatalogNavigation(nodes: CatalogNode[]): CatalogNode[] {
  return nodes.map((root) => root.slug !== "canas" ? root : {
    ...root,
    children: root.children.map((node) => node.slug !== "popping" ? node : {
      ...node, slug: "jigging", name: "Jigging",
      description: normalizeRodCatalogText(node.description),
      landingTitle: normalizeRodCatalogText(node.landingTitle ?? ""),
      shortDescription: normalizeRodCatalogText(node.shortDescription ?? ""),
      imageAlt: normalizeRodCatalogText(node.imageAlt ?? ""),
    }),
  });
}

export function normalizeCatalogCategories(categories: ProductCategory[]): ProductCategory[] {
  return categories.map((category) => category.slug !== "canas" ? category : {
    ...category,
    subcategories: category.subcategories.map((node) => node.slug === "popping"
      ? { ...node, slug: "jigging", name: "Jigging" } : node),
  });
}

export function getProductFormCatalog(nodes: CatalogNode[]): CatalogNode[] {
  return normalizeCatalogNavigation(nodes).map((root) => {
    if (root.slug !== "senuelos") return root;
    const environments = root.children.filter((node) => ["para-rio", "para-mar"].includes(node.slug));
    const selectable = root.children.filter((node) => !["para-rio", "para-mar"].includes(node.slug));
    return {
      ...root,
      children: selectable.map((technique) => {
        // Los identificadores de curricanes y jigs se conservan al mostrarlos
        // debajo de su técnica. Así se pueden seguir editando los existentes.
        const legacySlugs = technique.slug === "trolling" ? ["curricanes"] : technique.slug === "jigging" ? ["jigs"] : [];
        const legacyChildren = environments.flatMap((environment) => environment.children)
          .filter((node) => legacySlugs.includes(node.slug));
        const knownIds = new Set(technique.children.map((node) => node.id));
        return {
          ...technique,
          children: [...technique.children, ...legacyChildren.filter((node) => !knownIds.has(node.id))
            .map((node) => ({ ...node, parentId: technique.id }))],
        };
      }),
    };
  });
}
