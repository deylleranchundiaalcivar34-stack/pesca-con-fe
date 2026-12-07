import "server-only";

import { unstable_cache } from "next/cache";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient } from "@/lib/supabase/publico";
import { createClient } from "@/lib/supabase/server";
import { readAllRows, readRowsByIds } from "@/lib/supabase/consultas-paginadas";
import { getCatalogClassificationRename, normalizeCatalogCategories, normalizeCatalogNavigation, normalizeProductCatalogPath } from "@/lib/estructura-catalogo";
import { getProductImagesForView } from "@/lib/imagenes-producto";
import { HOME_PRODUCT_LIMIT } from "@/lib/productos-portada";
import { bankAccounts as fallbackBankAccounts, businessConfig as fallbackBusinessConfig, categories as fallbackCategories } from "@/data/datos-negocio";
import type { BankAccount, BusinessConfig } from "@/types/negocio";
import type { AdminOrderDetails, AdminOrderSummary, Order, OrderItem } from "@/types/pedido";
import type {
  AdminProductSummary,
  CatalogLanding,
  CatalogAttribute,
  CatalogNode,
  CatalogPathItem,
  Product,
  ProductCategory,
  ProductImage,
  ProductVariant,
} from "@/types/producto";

type DbProduct = {
  id: string;
  slug: string;
  nombre: string;
  sku: string;
  marca: string | null;
  marca_slug?: string | null;
  marca_logo_url?: string | null;
  marca_logo_width?: number | null;
  marca_logo_height?: number | null;
  categoria: string;
  categoria_slug: string;
  subcategoria: string | null;
  subcategoria_slug: string | null;
  catalogo_nodo_id?: string | null;
  catalogo_ruta_ids?: string[] | null;
  catalogo_ruta_nombres?: string[] | null;
  catalogo_ruta_slugs?: string[] | null;
  catalogo_ruta_niveles?: string[] | null;
  precio: number | string;
  precio_oferta: number | string | null;
  nombre_opcion_base?: string | null;
  stock: number;
  descripcion: string;
  caracteristicas: string[] | null;
  atributos?: Record<string, unknown> | null;
  youtube_video_id: string | null;
  destacado: boolean;
  activo: boolean;
  imagen_principal: string | null;
  imagen_alt: string | null;
};

type DbCatalogNode = {
  id: string;
  parent_id: string | null;
  nombre: string;
  slug: string;
  nivel: string;
  descripcion: string | null;
  imagen: string | null;
  activo: boolean;
  orden: number;
  titulo_landing?: string | null;
  descripcion_corta?: string | null;
  contenido_tecnico?: string | null;
  imagen_alt?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  open_graph_image?: string | null;
  indexable?: boolean | null;
  actualizado_en?: string | null;
};

type DbCatalogLandingContent = DbCatalogNode;

type DbCatalogAttribute = {
  id: string;
  catalogo_nodo_id: string;
  clave: string;
  etiqueta: string;
  tipo: CatalogAttribute["type"];
  unidad: string | null;
  opciones: string[] | null;
  obligatorio: boolean;
  filtrable: boolean;
  orden: number;
};

type DbImage = {
  id: string;
  producto_id: string;
  variante_id: string | null;
  cloudinary_secure_url: string;
  alt: string;
  color: string | null;
  principal: boolean;
  orden: number;
  activo: boolean;
};

type DbProductVariant = {
  id: string;
  producto_id: string;
  nombre: string;
  descripcion: string | null;
  atributos?: Record<string, unknown> | null;
  sku: string | null;
  precio: number | string;
  precio_oferta: number | string | null;
  precio_adicional: number | string | null;
  stock: number;
  imagen: string | null;
  activo: boolean;
  orden: number;
};

const placeholderImage = "/images/products/product-placeholder.png";
// Mantiene el catalogo agil y limita a cinco minutos los datos obsoletos si Supabase
// cambia fuera del panel administrador, donde las etiquetas se invalidan al instante.
const publicDataRevalidateSeconds = 60 * 5;
const catalogClassificationCacheVersion = "catalog-classifications-v2";

// Normaliza numeros que pueden llegar como string desde Supabase.
function toNumber(value: number | string | null | undefined) {
  return typeof value === "number" ? value : Number(value ?? 0);
}

function buildCatalogPath(row: DbProduct): CatalogPathItem[] {
  const names = row.catalogo_ruta_nombres ?? [];
  const slugs = row.catalogo_ruta_slugs ?? [];
  const levels = row.catalogo_ruta_niveles ?? [];
  const ids = row.catalogo_ruta_ids ?? [];

  if (names.length && slugs.length) {
    return names.map((name, index) => ({
      id: ids[index],
      name,
      slug: slugs[index] ?? "",
      level: levels[index] ?? (index === 0 ? "Categoria" : "Nivel"),
    }));
  }

  return [
    {
      name: row.categoria,
      slug: row.categoria_slug,
      level: "Categoria",
    },
    row.subcategoria && row.subcategoria_slug
      ? {
          name: row.subcategoria,
          slug: row.subcategoria_slug,
          level: "Subcategoria",
        }
      : null,
  ].filter((item): item is CatalogPathItem => Boolean(item));
}

function buildCatalogTree(rows: DbCatalogNode[]): CatalogNode[] {
  const nodes = new Map<string, CatalogNode>();

  rows.forEach((row) => {
    nodes.set(row.id, {
      id: row.id,
      parentId: row.parent_id,
      name: row.nombre,
      slug: row.slug,
      level: row.nivel,
      description: row.descripcion ?? "",
      image: row.imagen,
      isActive: row.activo,
      sortOrder: row.orden,
      children: [],
      landingTitle: row.titulo_landing ?? "",
      shortDescription: row.descripcion_corta ?? "",
      technicalContent: row.contenido_tecnico ?? "",
      imageAlt: row.imagen_alt ?? "",
      metaTitle: row.meta_title ?? "",
      metaDescription: row.meta_description ?? "",
      openGraphImage: row.open_graph_image,
      isIndexable: row.indexable ?? true,
      updatedAt: row.actualizado_en ?? undefined,
    });
  });

  const roots: CatalogNode[] = [];

  nodes.forEach((node) => {
    if (node.parentId && nodes.has(node.parentId)) {
      nodes.get(node.parentId)?.children.push(node);
      return;
    }

    roots.push(node);
  });

  const sortNodes = (items: CatalogNode[]) => {
    items.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    items.forEach((item) => sortNodes(item.children));
  };

  sortNodes(roots);
  return roots;
}

function flattenCatalogNodes(
  nodes: CatalogNode[],
  path: CatalogPathItem[] = [],
): Map<string, CatalogPathItem[]> {
  const paths = new Map<string, CatalogPathItem[]>();

  for (const node of nodes) {
    const nextPath = [
      ...path,
      {
        id: node.id,
        name: node.name,
        slug: node.slug,
        level: node.level,
      },
    ];

    paths.set(node.id, nextPath);
    flattenCatalogNodes(node.children, nextPath).forEach((value, key) => {
      paths.set(key, value);
    });
  }

  return paths;
}

// Lista todos los caminos activos para sitemap y navegacion jerarquica.
function listCatalogPaths(
  nodes: CatalogNode[],
  parentPath: CatalogPathItem[] = [],
): CatalogPathItem[][] {
  return nodes.flatMap((node) => {
    const path = [
      ...parentPath,
      {
        id: node.id,
        name: node.name,
        slug: node.slug,
        level: node.level,
      },
    ];

    return [path, ...listCatalogPaths(node.children, path)];
  });
}

// Resuelve cada segmento dentro de sus hermanos para validar el camino completo.
function findCatalogNodeByPath(nodes: CatalogNode[], slugs: string[]) {
  const breadcrumbs: CatalogPathItem[] = [];
  let currentNodes = nodes;
  let currentNode: CatalogNode | undefined;

  for (const slug of slugs) {
    currentNode = currentNodes.find((node) => node.slug === slug && node.isActive);

    if (!currentNode) {
      return null;
    }

    breadcrumbs.push({
      id: currentNode.id,
      name: currentNode.name,
      slug: currentNode.slug,
      level: currentNode.level,
    });
    currentNodes = currentNode.children;
  }

  return currentNode ? { node: currentNode, breadcrumbs } : null;
}

// Convierte una fila publica de producto al modelo que renderiza la tienda.
function mapProduct(
  row: DbProduct,
  images: ProductImage[] = [],
  variants: ProductVariant[] = [],
  view: "public" | "admin" = "public",
): Product {
  const safeImages = getProductImagesForView(images, variants, view);
  const mainImage = safeImages.find((image) => image.isMain) ?? safeImages[0] ?? {
    url: row.imagen_principal ?? placeholderImage,
    alt: row.imagen_alt ?? row.nombre,
  };
  const catalogPath = normalizeProductCatalogPath(buildCatalogPath(row));
  const renamedSubcategory = getCatalogClassificationRename(row.categoria_slug, row.subcategoria_slug ?? undefined);
  const isJiggingRod = catalogPath[0]?.slug === "canas" && catalogPath[1]?.slug === "jigging";

  return {
    id: row.id,
    slug: row.slug,
    name: row.nombre,
    sku: row.sku,
    brand: row.marca ?? "Sin marca",
    brandSlug: row.marca_slug ?? undefined,
    brandLogo:
      row.marca_logo_url &&
      Number(row.marca_logo_width) > 0 &&
      Number(row.marca_logo_height) > 0
        ? {
            url: row.marca_logo_url,
            width: Number(row.marca_logo_width),
            height: Number(row.marca_logo_height),
          }
        : undefined,
    category: row.categoria,
    categorySlug: row.categoria_slug,
    subcategory: isJiggingRod ? "Jigging" : renamedSubcategory?.name ?? row.subcategoria ?? "General",
    subcategorySlug: isJiggingRod ? "jigging" : renamedSubcategory?.slug ?? row.subcategoria_slug ?? "general",
    catalogNodeId: row.catalogo_nodo_id ?? undefined,
    catalogPath,
    price: toNumber(row.precio),
    offerPrice: row.precio_oferta == null ? undefined : toNumber(row.precio_oferta),
    baseOptionName: row.nombre_opcion_base?.trim() || undefined,
    stock: row.stock,
    description: row.descripcion,
    features: row.caracteristicas ?? [],
    attributes: Object.fromEntries(
      Object.entries(row.atributos ?? {}).flatMap(([key, value]) =>
        typeof value === "string" && value.trim() ? [[key, value]] : [],
      ),
    ),
    images: safeImages,
    variants: variants.map((variant) => ({
      ...variant,
      image:
        safeImages.find((image) => image.variantId === variant.id)?.url ??
        variant.image,
    })),
    mainImage: mainImage.url,
    imageAlt: mainImage.alt,
    youtubeVideoId: row.youtube_video_id ?? undefined,
    isFeatured: row.destacado,
    isActive: row.activo,
  };
}

function mapProductVariants(rows: DbProductVariant[]): ProductVariant[] {
  return rows.map((variant) => ({
    id: variant.id,
    productId: variant.producto_id,
    name: variant.nombre,
    description: variant.descripcion ?? "",
    attributes: Object.fromEntries(
      Object.entries(variant.atributos ?? {}).flatMap(([key, value]) =>
        typeof value === "string" && value.trim() ? [[key, value]] : [],
      ),
    ),
    sku: variant.sku ?? "",
    price: toNumber(variant.precio),
    offerPrice: variant.precio_oferta == null ? undefined : toNumber(variant.precio_oferta),
    additionalPrice:
      variant.precio_adicional == null ? undefined : toNumber(variant.precio_adicional),
    stock: variant.stock,
    image: variant.imagen ?? undefined,
    isActive: variant.activo,
    sortOrder: variant.orden,
  }));
}

async function getPublicProductVariants(supabase: SupabaseClient, productId: string) {
  const { data, error } = await supabase
    .from("producto_variantes")
    .select("id, producto_id, nombre, descripcion, atributos, sku, precio, precio_oferta, precio_adicional, stock, imagen, activo, orden")
    .eq("producto_id", productId)
    .eq("activo", true)
    .order("orden", { ascending: true });

  if (error) throw new Error(error.message);

  return mapProductVariants((data ?? []) as DbProductVariant[]);
}

async function getProductVariantsByProductIds(
  supabase: SupabaseClient,
  productIds: string[],
  includeInactive = false,
) {
  if (!productIds.length) return new Map<string, ProductVariant[]>();

  const variantsQuery = (ids: string[]) => supabase
    .from("producto_variantes")
    .select("id, producto_id, nombre, descripcion, atributos, sku, precio, precio_oferta, precio_adicional, stock, imagen, activo, orden")
    .in("producto_id", ids)
    .order("orden", { ascending: true });

  let rows: DbProductVariant[];
  if (includeInactive) {
    rows = await readRowsByIds(productIds, (ids, from, to) => variantsQuery(ids).order("nombre").order("id").range(from, to).returns<DbProductVariant[]>());
  } else {
    const { data, error } = await variantsQuery(productIds).eq("activo", true).order("id");
    if (error) throw new Error(error.message);
    rows = (data ?? []) as DbProductVariant[];
  }

  const grouped = new Map<string, DbProductVariant[]>();

  for (const variant of rows) {
    grouped.set(variant.producto_id, [...(grouped.get(variant.producto_id) ?? []), variant]);
  }

  return new Map(
    Array.from(grouped.entries()).map(([productId, variants]) => [
      productId,
      mapProductVariants(variants),
    ]),
  );
}

// Ordena y adapta las imagenes activas de un producto.
function mapImages(rows: DbImage[]) {
  return rows
    .filter((row) => row.activo)
    .sort((a, b) => Number(b.principal) - Number(a.principal) || a.orden - b.orden)
    .map<ProductImage>((row) => ({
      id: row.id,
      url: row.cloudinary_secure_url,
      alt: row.alt,
      color: row.color?.trim() || undefined,
      variantId: row.variante_id ?? undefined,
      isMain: row.principal,
    }));
}

// Carga las imágenes activas de varios productos.
async function getProductImagesByProductIds(
  supabase: SupabaseClient,
  productIds: string[],
  paged = false,
) {
  if (!productIds.length) {
    return new Map<string, ProductImage[]>();
  }

  const imagesQuery = (ids: string[]) => supabase
    .from("producto_imagenes")
    .select("id, producto_id, variante_id, cloudinary_secure_url, alt, color, principal, orden, activo")
    .in("producto_id", ids)
    .eq("activo", true)
    .order("principal", { ascending: false })
    .order("orden", { ascending: true })
    .order("id");

  let rows: DbImage[];
  if (paged) {
    rows = await readRowsByIds(productIds, (ids, from, to) => imagesQuery(ids).range(from, to).returns<DbImage[]>());
  } else {
    const { data, error } = await imagesQuery(productIds);
    if (error) throw new Error(error.message);
    rows = (data ?? []) as DbImage[];
  }

  const grouped = new Map<string, DbImage[]>();
  for (const image of rows) {
    grouped.set(image.producto_id, [...(grouped.get(image.producto_id) ?? []), image]);
  }

  return new Map(
    Array.from(grouped.entries()).map(([productId, rows]) => [productId, mapImages(rows)]),
  );
}

// Completa las tarjetas en dos consultas agrupadas, sin consultar por cada producto.
async function mapPublicProductsWithMedia(
  supabase: SupabaseClient,
  rows: DbProduct[],
) {
  const productIds = rows.map((row) => row.id);
  const [imagesByProduct, variantsByProduct] = await Promise.all([
    getProductImagesByProductIds(supabase, productIds),
    getProductVariantsByProductIds(supabase, productIds),
  ]);

  return rows.map((row) =>
    mapProduct(
      row,
      imagesByProduct.get(row.id),
      variantsByProduct.get(row.id),
    ),
  );
}

const getCachedProducts = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("productos_publicos")
      .select("*")
      .order("nombre", { ascending: true });

    if (error || !data) {
      return [];
    }

    return mapPublicProductsWithMedia(supabase, data as DbProduct[]);
  },
  ["public-products", catalogClassificationCacheVersion],
  {
    tags: ["products"],
    revalidate: publicDataRevalidateSeconds,
  },
);

// Limita la consulta a los espacios de la portada antes de cargar fotos y variantes.
const getCachedHomeProducts = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("productos")
      .select("id")
      .eq("activo", true)
      .order("destacado", { ascending: false })
      .order("creado_en", { ascending: false, nullsFirst: false })
      .order("id")
      .limit(HOME_PRODUCT_LIMIT);

    if (error?.code === "42703") {
      // Mantiene la portada disponible mientras la base tiene el esquema anterior.
      const legacy = await supabase
        .from("productos_publicos")
        .select("*")
        .order("destacado", { ascending: false })
        .order("nombre")
        .order("id")
        .limit(HOME_PRODUCT_LIMIT);
      if (legacy.error) throw new Error(legacy.error.message);
      return mapPublicProductsWithMedia(supabase, legacy.data as DbProduct[]);
    }
    if (error) throw new Error(error.message);
    if (!data.length) return [];

    const ids = data.map(({ id }) => id as string);
    const { data: rows, error: rowsError } = await supabase
      .from("productos_publicos")
      .select("*")
      .in("id", ids)
      .returns<DbProduct[]>();
    if (rowsError) throw new Error(rowsError.message);

    const rowsById = new Map(rows.map((row) => [row.id, row]));
    const orderedRows = ids.flatMap((id) => {
      const row = rowsById.get(id);
      return row ? [row] : [];
    });
    return mapPublicProductsWithMedia(supabase, orderedRows);
  },
  ["public-home-products-v2", catalogClassificationCacheVersion],
  {
    tags: ["products"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedProductsByIds = unstable_cache(
  async (productIds: string[]) => {
    if (!productIds.length) return [];

    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("productos_publicos")
      .select("*")
      .in("id", productIds);

    if (error || !data) return [];

    return mapPublicProductsWithMedia(supabase, data as DbProduct[]);
  },
  ["public-products-by-ids", catalogClassificationCacheVersion],
  {
    tags: ["products"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedRelatedCandidates = unstable_cache(
  async (rootCategorySlug: string, excludedProductId: string) => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("productos_publicos")
      .select("*")
      .eq("categoria_slug", rootCategorySlug)
      .neq("id", excludedProductId)
      .order("nombre", { ascending: true })
      .limit(32);

    if (error || !data) return [];

    return mapPublicProductsWithMedia(supabase, data as DbProduct[]);
  },
  ["public-related-products", catalogClassificationCacheVersion],
  {
    tags: ["products"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedProductBySlug = unstable_cache(
  async (slug: string) => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("productos_publicos")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const row = data as DbProduct;
    const [imagesByProduct, variants] = await Promise.all([
      getProductImagesByProductIds(supabase, [row.id]),
      getPublicProductVariants(supabase, row.id),
    ]);

    return mapProduct(row, imagesByProduct.get(row.id), variants);
  },
  ["public-product-by-slug", catalogClassificationCacheVersion],
  {
    tags: ["products"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedProductSlugs = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("productos_publicos")
      .select("slug")
      .eq("activo", true)
      .order("slug", { ascending: true });

    if (error || !data) {
      return [];
    }

    return data.map((row) => row.slug as string);
  },
  ["public-product-slugs"],
  {
    tags: ["products"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedCategories = unstable_cache(
  async (): Promise<ProductCategory[]> => {
    const supabase = createPublicClient();
    const { data: categories } = await supabase
      .from("categorias")
      .select("id, nombre, slug, activa")
      .eq("activa", true)
      .order("nombre", { ascending: true });

    if (!categories?.length) {
      return fallbackCategories;
    }

    const { data: subcategories } = await supabase
      .from("subcategorias")
      .select("categoria_id, nombre, slug, activa")
      .eq("activa", true)
      .order("nombre", { ascending: true });

    return normalizeCatalogCategories(categories.map((category) => ({
      name: category.nombre,
      slug: category.slug,
      description:
        fallbackCategories.find((fallback) => fallback.slug === category.slug)?.description ?? "",
      image:
        fallbackCategories.find((fallback) => fallback.slug === category.slug)?.image ??
        "/images/categorias/carretes.webp",
      subcategories: (subcategories ?? [])
        .filter((subcategory) => subcategory.categoria_id === category.id)
        .map((subcategory) => ({
          name: subcategory.nombre,
          slug: subcategory.slug,
        })),
    })));
  },
  ["public-categories", catalogClassificationCacheVersion],
  {
    tags: ["categories"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedCatalogNavigation = unstable_cache(
  async (): Promise<CatalogNode[]> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("catalogo_nodos")
      .select("id, parent_id, nombre, slug, nivel, descripcion, imagen, activo, orden")
      .eq("activo", true)
      .order("orden", { ascending: true })
      .order("nombre", { ascending: true });

    if (error || !data?.length) {
      const categories = await getCachedCategories();
      return categories.map((category, categoryIndex) => ({
        id: `fallback-${category.slug}`,
        parentId: null,
        name: category.name,
        slug: category.slug,
        level: "Categoria",
        description: category.description,
        image: category.image,
        isActive: true,
        sortOrder: categoryIndex,
        children: category.subcategories.map((subcategory, subcategoryIndex) => ({
          id: `fallback-${category.slug}-${subcategory.slug}`,
          parentId: `fallback-${category.slug}`,
          name: subcategory.name,
          slug: subcategory.slug,
          level: "Tipo",
          description: "",
          image: null,
          isActive: true,
          sortOrder: subcategoryIndex,
          children: [],
        })),
      }));
    }

    return normalizeCatalogNavigation(buildCatalogTree(data as DbCatalogNode[]));
  },
  ["public-catalog-navigation", catalogClassificationCacheVersion],
  {
    tags: ["categories", "catalog"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedCatalogLandingContent = unstable_cache(
  async (nodeId: string) => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("catalogo_nodos")
      .select("*")
      .eq("id", nodeId)
      .eq("activo", true)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data as DbCatalogLandingContent;
  },
  ["public-catalog-landing-content"],
  {
    tags: ["catalog"],
    revalidate: publicDataRevalidateSeconds,
  },
);

const getCachedBrands = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from("marcas")
      .select("id, nombre, slug")
      .eq("activa", true)
      .order("nombre", { ascending: true });

    return data ?? [];
  },
  ["public-brands"],
  {
    tags: ["brands"],
    revalidate: publicDataRevalidateSeconds,
  },
);

// Lista productos visibles para catalogo, inicio y detalle.
export async function getProducts() {
  return getCachedProducts();
}

// Devuelve los destacados y completa los espacios de portada con las altas recientes.
export async function getHomeProducts() {
  return getCachedHomeProducts().catch(() => []);
}

// Recupera una seleccion concreta, utilizada por la lista de deseos del navegador.
export async function getProductsByIds(productIds: string[]) {
  const normalizedIds = Array.from(
    new Set(productIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id))),
  )
    .slice(0, 50)
    .sort();
  const products = await getCachedProductsByIds(normalizedIds);
  const orderById = new Map(productIds.map((id, index) => [id, index]));

  return products.sort(
    (first, second) =>
      (orderById.get(first.id) ?? Number.MAX_SAFE_INTEGER) -
      (orderById.get(second.id) ?? Number.MAX_SAFE_INTEGER),
  );
}

// Busca candidatos por nombre o por su slug derivado del nombre sin descargar
// el catálogo completo. La coincidencia final se valida sobre el título visible.
export async function searchProductsByTitleTerms(terms: string[], limit = 100) {
  const safeTerms = Array.from(
    new Set(
      terms
        .map((term) => term.toLowerCase().replace(/[^a-z0-9]/g, ""))
        .filter((term) => term.length >= 2),
    ),
  ).slice(0, 10);

  if (!safeTerms.length) return [];

  const searchableColumns = ["nombre", "slug"];
  const filters = safeTerms.flatMap((term) =>
    searchableColumns.map((column) => `${column}.ilike.%${term}%`),
  );
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("productos_publicos")
    .select("*")
    .or(filters.join(","))
    .limit(Math.min(Math.max(limit, 1), 100));

  if (error || !data) return [];

  const rows = data as DbProduct[];
  const variantsByProduct = await getProductVariantsByProductIds(
    supabase,
    rows.map((row) => row.id),
  );

  return rows.map((row) =>
    mapProduct(row, undefined, variantsByProduct.get(row.id)),
  );
}

// Busca un producto publico por slug.
export async function getProductBySlug(slug: string) {
  return getCachedProductBySlug(slug);
}

// Prioriza la rama mas cercana del catalogo y luego sube hacia su categoria raiz.
export async function getRelatedProducts(product: Product, limit = 8) {
  const products = await getCachedRelatedCandidates(product.categorySlug, product.id);
  const productPath = product.catalogPath.map((item) => item.id ?? item.slug);

  return products
    .filter(
      (candidate) =>
        candidate.id !== product.id &&
        candidate.catalogPath[0]?.slug === product.catalogPath[0]?.slug,
    )
    .map((candidate, originalIndex) => {
      const candidatePath = candidate.catalogPath.map((item) => item.id ?? item.slug);
      let commonDepth = 0;

      while (
        commonDepth < productPath.length &&
        productPath[commonDepth] === candidatePath[commonDepth]
      ) {
        commonDepth += 1;
      }

      return { candidate, commonDepth, originalIndex };
    })
    .sort(
      (left, right) =>
        right.commonDepth - left.commonDepth || left.originalIndex - right.originalIndex,
    )
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}

// Lista slugs activos para prerenderizar detalles de producto.
export async function getProductSlugs() {
  return getCachedProductSlugs();
}

// Carga categorias activas y usa datos locales como respaldo visual.
export async function getCategories(): Promise<ProductCategory[]> {
  return getCachedCategories();
}

// Carga el arbol de navegacion comercial del catalogo.
export const getCatalogNavigation = cache(getCachedCatalogNavigation);

async function readCatalogAttributes(): Promise<CatalogAttribute[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("catalogo_atributos")
    .select("id, catalogo_nodo_id, clave, etiqueta, tipo, unidad, opciones, obligatorio, filtrable, orden")
    .eq("activo", true)
    .order("orden", { ascending: true })
    .order("etiqueta", { ascending: true });

  if (error) throw new Error(error.message);

  return (data as DbCatalogAttribute[]).map((attribute) => ({
    id: attribute.id,
    catalogNodeId: attribute.catalogo_nodo_id,
    key: attribute.clave,
    label: attribute.etiqueta,
    type: attribute.tipo,
    unit: attribute.unidad ?? undefined,
    options: attribute.opciones ?? [],
    isRequired: attribute.obligatorio,
    isFilterable: attribute.filtrable,
    sortOrder: attribute.orden,
  }));
}

const getCachedCatalogAttributes = unstable_cache(readCatalogAttributes, ["public-catalog-attributes"], {
  tags: ["catalog"],
  revalidate: publicDataRevalidateSeconds,
});

// Comparte las definiciones entre páginas públicas. El administrador consulta las vigentes.
export function getCatalogAttributes({ fresh = false } = {}) {
  return (fresh ? readCatalogAttributes() : getCachedCatalogAttributes()).catch(() => []);
}

// Obtiene valores estructurados para conservarlos al editar un producto.
export async function getAdminProductAttributes(productId: string): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("producto_atributos")
    .select("valor, catalogo_atributos!inner(clave)")
    .eq("producto_id", productId);

  if (error) throw new Error(error.message);

  return Object.fromEntries(
    (data ?? []).flatMap((row) => {
      const relation = row.catalogo_atributos as unknown as { clave?: string } | null;
      return relation?.clave && row.valor ? [[relation.clave, row.valor]] : [];
    }),
  );
}

// Resuelve la cabecera sin esperar la consulta de productos.
const readCatalogLanding = cache(async (...slugs: string[]): Promise<CatalogLanding | null> => {
  if (!slugs.length || slugs.some((slug) => !slug.trim())) {
    return null;
  }

  const resolved = findCatalogNodeByPath(await getCatalogNavigation(), slugs);

  if (!resolved) {
    return null;
  }

  const contentRow = await getCachedCatalogLandingContent(resolved.node.id);
  const rename = slugs.length === 2 ? getCatalogClassificationRename(slugs[0], contentRow?.slug) : undefined;
  const normalizeText = (value: string) => rename ? value.replace(rename.text, rename.name) : value;
  const shortDescription =
    normalizeText(contentRow?.descripcion_corta?.trim() || resolved.node.description);
  const title = normalizeText(contentRow?.titulo_landing?.trim() || resolved.node.name);

  return {
    node: resolved.node,
    breadcrumbs: resolved.breadcrumbs,
    children: resolved.node.children,
    content: {
      title,
      shortDescription,
      technicalContent: normalizeText(contentRow?.contenido_tecnico?.trim() || ""),
      image: contentRow?.imagen ?? resolved.node.image,
      imageAlt: normalizeText(contentRow?.imagen_alt?.trim() || title),
      metaTitle: normalizeText(contentRow?.meta_title?.trim() || title),
      metaDescription: normalizeText(contentRow?.meta_description?.trim() || shortDescription),
      openGraphImage: contentRow?.open_graph_image ?? contentRow?.imagen ?? resolved.node.image,
      isIndexable: contentRow?.indexable ?? true,
    },
  };
});

export function getCatalogLanding(slugs: string[]) {
  return readCatalogLanding(...slugs);
}

// Devuelve las rutas completas de todos los nodos activos del catalogo.
export async function getCatalogPaths(): Promise<CatalogPathItem[][]> {
  return listCatalogPaths(await getCachedCatalogNavigation());
}

// Lista marcas activas para filtros y formularios.
export async function getBrands() {
  return getCachedBrands();
}

// Lista marcas del panel admin, incluyendo inactivas.
export async function getAdminBrands() {
  const supabase = await createClient();
  return readAllRows((from, to) => supabase
    .from("marcas")
    .select(
      "id, nombre, slug, activa, cloudinary_secure_url, cloudinary_width, cloudinary_height",
    )
    .order("nombre", { ascending: true })
    .order("id")
    .range(from, to));
}

// Busca una marca para su formulario de edición administrativa.
export async function getAdminBrandById(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("marcas")
    .select(
      "id, nombre, slug, activa, cloudinary_secure_url, cloudinary_width, cloudinary_height",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

// Lista nodos del catalogo para administracion, incluyendo inactivos.
async function getAdminCatalogNodes(supabase: SupabaseClient): Promise<CatalogNode[]> {
  const { data, error } = await supabase
    .from("catalogo_nodos")
    .select(
      "id, parent_id, nombre, slug, nivel, activo, orden",
    )
    .order("orden", { ascending: true })
    .order("nombre", { ascending: true });

  if (error) throw new Error(error.message);
  if (!data?.length) return [];

  return normalizeCatalogNavigation(buildCatalogTree(data.map((row) => ({ ...row, descripcion: null, imagen: null }))));
}

// Devuelve la configuracion comercial usada en checkout y datos estructurados.
export async function getBusinessConfig(): Promise<BusinessConfig> {
  return fallbackBusinessConfig;
}

// Devuelve cuentas bancarias disponibles para transferencias.
export async function getBankAccounts(): Promise<BankAccount[]> {
  return fallbackBankAccounts;
}

type DbAdminProductSummary = Pick<DbProduct,
  "id" | "nombre" | "sku" | "precio" | "precio_oferta" | "nombre_opcion_base" | "stock" | "destacado" | "activo" | "catalogo_nodo_id"
> & {
  categorias: { nombre: string; slug: string } | null;
  subcategorias: { nombre: string; slug: string } | null;
  marcas: { nombre: string } | null;
  producto_variantes: Pick<DbProductVariant, "id" | "nombre" | "sku" | "precio" | "precio_oferta" | "stock" | "activo">[];
  producto_imagenes?: Pick<DbImage, "cloudinary_secure_url" | "alt">[];
};

type DbAdminEditProduct = Omit<DbAdminProductSummary, "producto_imagenes" | "producto_variantes" | "marcas"> &
  Pick<DbProduct, "slug" | "descripcion" | "caracteristicas" | "youtube_video_id"> & {
    marcas: {
      nombre: string;
      slug: string;
      cloudinary_secure_url: string | null;
      cloudinary_width: number | null;
      cloudinary_height: number | null;
    } | null;
  };

export async function getAdminProductSummaries({ id, includeImage = false, supabase: client }: {
  id?: string;
  includeImage?: boolean;
  supabase?: SupabaseClient;
} = {}): Promise<AdminProductSummary[]> {
  const supabase = client ?? await createClient();
  const columns = "id,nombre,sku,precio,precio_oferta,nombre_opcion_base,stock,destacado,activo,catalogo_nodo_id,categorias(nombre,slug),subcategorias(nombre,slug),marcas(nombre),producto_variantes(id,nombre,sku,precio,precio_oferta,stock,activo)";
  const [rows, catalogNodes] = await Promise.all([
    readAllRows((from, to) => {
      let query = supabase.from("productos")
        .select(includeImage ? `${columns},producto_imagenes(cloudinary_secure_url,alt)` : columns)
        .eq("producto_variantes.activo", true)
        .order("orden", { referencedTable: "producto_variantes" })
        .order("id", { referencedTable: "producto_variantes" });
      if (id) query = query.eq("id", id);
      if (includeImage) {
        query = query.eq("producto_imagenes.activo", true)
          .order("principal", { referencedTable: "producto_imagenes", ascending: false })
          .order("orden", { referencedTable: "producto_imagenes" })
          .order("id", { referencedTable: "producto_imagenes" })
          .limit(1, { referencedTable: "producto_imagenes" });
      }
      return query.order("nombre").order("id").range(from, to).returns<DbAdminProductSummary[]>();
    }),
    getAdminCatalogNodes(supabase),
  ]);
  const paths = flattenCatalogNodes(catalogNodes);

  return rows.map((row) => {
    const category = row.categorias?.nombre ?? "Sin categoría";
    const categorySlug = row.categorias?.slug ?? "sin-categoria";
    const legacyPath: CatalogPathItem[] = [{ name: category, slug: categorySlug, level: "Categoria" }];
    if (row.subcategorias) legacyPath.push({ name: row.subcategorias.nombre, slug: row.subcategorias.slug, level: "Subcategoria" });
    const catalogPath = paths.get(row.catalogo_nodo_id ?? "") ?? legacyPath;
    const image = row.producto_imagenes?.[0];
    return {
      id: row.id,
      name: row.nombre,
      sku: row.sku,
      brand: row.marcas?.nombre ?? "Sin marca",
      category,
      categorySlug,
      catalogPath: normalizeProductCatalogPath(catalogPath),
      price: toNumber(row.precio),
      offerPrice: row.precio_oferta == null ? undefined : toNumber(row.precio_oferta),
      baseOptionName: row.nombre_opcion_base?.trim() || undefined,
      stock: row.stock,
      isFeatured: row.destacado,
      isActive: row.activo,
      mainImage: image?.cloudinary_secure_url ?? placeholderImage,
      imageAlt: image?.alt || row.nombre,
      variants: row.producto_variantes.map((variant) => ({
        id: variant.id,
        name: variant.nombre,
        sku: variant.sku ?? "",
        price: toNumber(variant.precio),
        offerPrice: variant.precio_oferta == null ? undefined : toNumber(variant.precio_oferta),
        stock: variant.stock,
        isActive: variant.activo,
      })),
    };
  });
}

export async function getAdminProductById(id: string) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const supabase = await createClient();
  const [result, catalogNodes, imagesByProduct, variantsByProduct] = await Promise.all([
    supabase.from("productos")
      .select("id,slug,nombre,sku,precio,precio_oferta,nombre_opcion_base,stock,descripcion,caracteristicas,youtube_video_id,destacado,activo,catalogo_nodo_id,categorias(nombre,slug),subcategorias(nombre,slug),marcas(nombre,slug,cloudinary_secure_url,cloudinary_width,cloudinary_height)")
      .eq("id", id).maybeSingle().overrideTypes<DbAdminEditProduct, { merge: false }>(),
    getAdminCatalogNodes(supabase),
    getProductImagesByProductIds(supabase, [id], true),
    getProductVariantsByProductIds(supabase, [id], true),
  ]);
  if (result.error) throw new Error(result.error.message);
  const row = result.data;
  if (!row) return null;

  const { categorias: category, subcategorias: subcategory, marcas: brand } = row;
  const catalogPath = flattenCatalogNodes(catalogNodes).get(row.catalogo_nodo_id ?? "");

  return mapProduct(
    {
      id: row.id,
      slug: row.slug,
      nombre: row.nombre,
      sku: row.sku,
      marca: brand?.nombre ?? null,
      marca_slug: brand?.slug ?? null,
      marca_logo_url: brand?.cloudinary_secure_url ?? null,
      marca_logo_width: brand?.cloudinary_width ?? null,
      marca_logo_height: brand?.cloudinary_height ?? null,
      categoria: category?.nombre ?? "Sin categoría",
      categoria_slug: category?.slug ?? "sin-categoria",
      subcategoria: subcategory?.nombre ?? null,
      subcategoria_slug: subcategory?.slug ?? null,
      catalogo_nodo_id: row.catalogo_nodo_id ?? null,
      catalogo_ruta_ids: catalogPath?.map((item) => item.id ?? "") ?? null,
      catalogo_ruta_nombres: catalogPath?.map((item) => item.name) ?? null,
      catalogo_ruta_slugs: catalogPath?.map((item) => item.slug) ?? null,
      catalogo_ruta_niveles: catalogPath?.map((item) => item.level) ?? null,
      precio: row.precio,
      precio_oferta: row.precio_oferta,
      nombre_opcion_base: row.nombre_opcion_base,
      stock: row.stock,
      descripcion: row.descripcion,
      caracteristicas: row.caracteristicas,
      youtube_video_id: row.youtube_video_id,
      destacado: row.destacado,
      activo: row.activo,
      imagen_principal: null,
      imagen_alt: null,
    },
    imagesByProduct.get(id),
    variantsByProduct.get(id),
    "admin",
  );
}

export async function getAdminOrders(client?: SupabaseClient, promotionCode?: string): Promise<AdminOrderSummary[]> {
  const supabase = client ?? await createClient();
  const orders = await readAllRows((from, to) => {
    const query = supabase.from("pedidos")
      .select("id,codigo,cliente_nombre_completo,cliente_celular,cliente_cedula,cliente_ciudad,estado,metodo_pago,estado_pago,tipo_entrega,total,descuento,promocion_codigo,pagado_en,creado_en")
      .eq("es_borrador_pago", false);
    if (promotionCode) query.eq("promocion_codigo", promotionCode).gt("descuento", 0);
    return query.order("creado_en", { ascending: false }).order("id", { ascending: false }).range(from, to);
  });

  return orders.map((order) => ({
    id: order.id,
    code: order.codigo,
    customer: {
      fullName: order.cliente_nombre_completo,
      cedula: order.cliente_cedula ?? undefined,
      phone: order.cliente_celular,
      city: order.cliente_ciudad ?? undefined,
    },
    discount: toNumber(order.descuento),
    promotionCode: order.promocion_codigo ?? undefined,
    total: toNumber(order.total),
    status: order.estado,
    paymentMethod: order.metodo_pago ?? "transferencia",
    paymentStatus: order.estado_pago ?? "pendiente",
    paidAt: order.pagado_en ?? undefined,
    deliveryType: order.tipo_entrega,
    createdAt: order.creado_en,
  }));
}

export async function getAdminOrderDetails(supabase: SupabaseClient, orderId: string): Promise<AdminOrderDetails | null> {
  const [orderResult, items] = await Promise.all([
    supabase.from("pedidos")
      .select("cliente_correo,cliente_provincia,cliente_direccion,cliente_referencia_entrega,subtotal,envio,recargo_pago,promocion_codigo")
      .eq("id", orderId).eq("es_borrador_pago", false).maybeSingle(),
    readAllRows((from, to) => supabase.from("pedido_items")
      .select("id,producto_id,variante_id,producto_nombre,variante_nombre,precio,cantidad")
      .eq("pedido_id", orderId).order("id").range(from, to)),
  ]);
  if (orderResult.error) throw new Error(orderResult.error.message);
  const order = orderResult.data;
  if (!order) return null;

  const promotion = order.promocion_codigo?.startsWith("EVENTO-")
    ? await supabase.from("eventos_descuento").select("nombre").eq("codigo", order.promocion_codigo).maybeSingle()
    : null;

  return {
    promotionName: promotion?.data?.nombre,
    customer: {
      email: order.cliente_correo ?? undefined,
      province: order.cliente_provincia ?? undefined,
      address: order.cliente_direccion ?? undefined,
      deliveryReference: order.cliente_referencia_entrega ?? undefined,
    },
    items: items.map((item) => ({
      productId: String(item.producto_id ?? item.id),
      variantId: typeof item.variante_id === "string" ? item.variante_id : undefined,
      variantName: typeof item.variante_nombre === "string" ? item.variante_nombre : undefined,
      productName: String(item.producto_nombre),
      price: toNumber(item.precio),
      quantity: Number(item.cantidad ?? 0),
    })),
    subtotal: toNumber(order.subtotal),
    shipping: toNumber(order.envio),
    paymentFee: toNumber(order.recargo_pago),
  };
}

// Carga pedidos asociados a un cliente autenticado.
export async function getCustomerOrders(userId: string): Promise<Order[]> {
  const supabase = await createClient();
  const { data: orders, error: ordersError } = await supabase
    .from("pedidos")
    .select("*")
    .eq("cliente_id", userId)
    .eq("es_borrador_pago", false)
    .order("creado_en", { ascending: false });

  if (ordersError) throw new Error(ordersError.message);

  if (!orders?.length) {
    return [];
  }

  const { data: items, error: itemsError } = await supabase
    .from("pedido_items")
    .select("*")
    .in(
      "pedido_id",
      orders.map((order) => order.id),
    );

  if (itemsError) throw new Error(itemsError.message);

  return orders.map((order) => ({
    id: order.id,
    code: order.codigo,
    customer: {
      fullName: order.cliente_nombre_completo,
      cedula: order.cliente_cedula ?? undefined,
      phone: order.cliente_celular,
      email: order.cliente_correo ?? undefined,
      province: order.cliente_provincia ?? undefined,
      city: order.cliente_ciudad ?? undefined,
      address: order.cliente_direccion ?? undefined,
      deliveryReference: order.cliente_referencia_entrega ?? undefined,
    },
    items: ((items ?? []) as Array<Record<string, unknown>>)
      .filter((item) => item.pedido_id === order.id)
      .map<OrderItem>((item) => ({
        productId: String(item.producto_id ?? item.id),
        variantId: typeof item.variante_id === "string" ? item.variante_id : undefined,
        variantName:
          typeof item.variante_nombre === "string" ? item.variante_nombre : undefined,
        variantSku: typeof item.variante_sku === "string" ? item.variante_sku : undefined,
        productName: String(item.producto_nombre),
        productSlug: String(item.producto_slug),
        image: typeof item.producto_imagen === "string" ? item.producto_imagen : placeholderImage,
        price: toNumber(item.precio as number | string | null | undefined),
        quantity: Number(item.cantidad ?? 0),
        categorySlug: String(item.categoria_slug),
      })),
    subtotal: toNumber(order.subtotal),
    discount: toNumber(order.descuento),
    promotionCode: order.promocion_codigo ?? undefined,
    shipping: toNumber(order.envio),
    paymentFee: toNumber(order.recargo_pago),
    total: toNumber(order.total),
    status: order.estado,
    paymentMethod: order.metodo_pago ?? "transferencia",
    paymentStatus: order.estado_pago ?? "pendiente",
    paidAt: order.pagado_en ?? undefined,
    deliveryType: order.tipo_entrega,
    createdAt: order.creado_en,
  }));
}
