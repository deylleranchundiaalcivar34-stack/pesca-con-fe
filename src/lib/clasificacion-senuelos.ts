export const LURE_ENVIRONMENT_TECHNIQUES = {
  "para-rio": ["spinning", "casting"],
  "para-mar": ["jigging", "trolling"],
} as const;

export type LureEnvironment = keyof typeof LURE_ENVIRONMENT_TECHNIQUES;
export type LureTechnique = "spinning" | "casting" | "jigging" | "trolling";

type LureClassificationSource = {
  categorySlug?: string;
  catalogPath: Array<{ slug: string }>;
  attributes: Record<string, string>;
  variants: Array<{ attributes: Record<string, string>; isActive: boolean }>;
};

const techniqueAliases: Record<string, LureTechnique> = {
  spinning: "spinning", casting: "casting", jigging: "jigging", trolling: "trolling",
  curricanes: "trolling", currican: "trolling", jigs: "jigging", jig: "jigging",
};

function normalizeTechnique(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
}

export function getLureTechniques(product: LureClassificationSource): LureTechnique[] {
  if ((product.catalogPath[0]?.slug ?? product.categorySlug) !== "senuelos") return [];
  const direct = product.catalogPath.slice(1).map((node) => node.slug)
    .filter((slug): slug is LureTechnique => ["spinning", "casting", "jigging", "trolling"].includes(slug));
  if (direct.length) return [...new Set(direct)];
  const values = [
    product.attributes.tecnica,
    ...product.variants.filter((variant) => variant.isActive).map((variant) => variant.attributes.tecnica),
  ];
  const explicit = [...new Set(values.flatMap((value) => {
    const technique = typeof value === "string" ? techniqueAliases[normalizeTechnique(value)] : undefined;
    return technique ? [technique] : [];
  }))];
  if (explicit.length) return explicit;
  return [...new Set(product.catalogPath.slice(1).flatMap((node) => {
    const technique = techniqueAliases[node.slug];
    return technique ? [technique] : [];
  }))];
}

// Río y mar se calculan desde la técnica; no son clasificaciones adicionales
// que el administrador deba elegir al registrar el producto.
export function getLureEnvironments(product: LureClassificationSource): LureEnvironment[] {
  if ((product.catalogPath[0]?.slug ?? product.categorySlug) !== "senuelos") return [];
  const techniques = getLureTechniques(product);
  if (techniques.length) {
    return (Object.keys(LURE_ENVIRONMENT_TECHNIQUES) as LureEnvironment[]).filter((environment) =>
      LURE_ENVIRONMENT_TECHNIQUES[environment].some((technique) => techniques.includes(technique)),
    );
  }
  // Compatibilidad para registros antiguos que todavía no tienen una técnica.
  return (Object.keys(LURE_ENVIRONMENT_TECHNIQUES) as LureEnvironment[]).filter((environment) =>
    product.catalogPath.some((node) => node.slug === environment),
  );
}

export function getLureSearchAliases(product: LureClassificationSource) {
  return getLureEnvironments(product).flatMap((environment) => environment === "para-rio"
    ? ["Para río", "Río", "Agua dulce"]
    : ["Para mar", "Mar", "Agua salada"]);
}
