import type { CatalogNode, CatalogPathItem, ProductCategory } from "@/types/producto";

const classificationRenames = [
  { root: "canas", previous: "popping", slug: "jigging", name: "Jigging", text: /popping/gi },
  { root: "lineas-y-aparejos", previous: "leaders", slug: "fluorocarbono", name: "Fluorocarbono", text: /\bleaders\b/gi },
];

export function getCatalogClassificationRename(root: string, previous?: string) {
  return classificationRenames.find((rename) => rename.root === root && rename.previous === previous);
}

export function normalizeCatalogPathKey(key: string) {
  const [root, classification, ...rest] = key.split("/");
  const rename = getCatalogClassificationRename(root, classification);
  return rename ? [root, rename.slug, ...rest].join("/") : key;
}

export function normalizeProductCatalogPath(path: CatalogPathItem[]) {
  const rename = getCatalogClassificationRename(path[0]?.slug, path[1]?.slug);
  return rename ? path.map((node, index) => index === 1 ? { ...node, name: rename.name, slug: rename.slug } : node) : path;
}

// Conserva los identificadores guardados de las clasificaciones renombradas.
export function normalizeCatalogNavigation(nodes: CatalogNode[]): CatalogNode[] {
  return nodes.map((root) => ({
    ...root,
    children: root.children.map((node) => {
      const rename = getCatalogClassificationRename(root.slug, node.slug);
      if (!rename) return node;
      return {
        ...node, slug: rename.slug, name: rename.name,
        description: node.description.replace(rename.text, rename.name),
        landingTitle: node.landingTitle?.replace(rename.text, rename.name),
        shortDescription: node.shortDescription?.replace(rename.text, rename.name),
        imageAlt: node.imageAlt?.replace(rename.text, rename.name),
      };
    }),
  }));
}

export function normalizeCatalogCategories(categories: ProductCategory[]): ProductCategory[] {
  return categories.map((category) => ({
    ...category,
    subcategories: category.subcategories.map((node) => {
      const rename = getCatalogClassificationRename(category.slug, node.slug);
      return rename ? { ...node, slug: rename.slug, name: rename.name } : node;
    }),
  }));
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
