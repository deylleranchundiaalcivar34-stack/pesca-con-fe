"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { deleteCloudinaryImage, uploadProductImage } from "@/lib/cloudinary";
import { validateColorImageSelection } from "@/lib/imagenes-producto";
import {
  MAX_PRODUCT_IMAGE_DIMENSION,
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGES,
  validateProductImageCount,
  validateProductImageFiles,
} from "@/lib/seguridad-imagenes";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import {
  PublicServerError,
  publicServerError,
  reportServerError,
} from "@/lib/safe-server-error";
import {
  getAutomaticVariantSummary,
  isLureAccessoryPath,
  MAX_PRODUCT_BASE_OPTION_NAME_LENGTH,
  SIZE_VARIANT_ATTRIBUTE_KEY,
  SIZE_VARIANT_MODE_VALUE,
  VARIANT_MODE_ATTRIBUTE_KEY,
} from "@/lib/opciones-producto";

type AdminClient = Awaited<ReturnType<typeof requireAdmin>>["supabase"];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ProductActionState = {
  status: "idle" | "error";
  message: string;
  productId?: string;
};

export type PermanentProductDeleteResult = {
  status: "success" | "warning" | "error";
  message: string;
  reason?: "deleted" | "confirmation" | "not_found" | "active" | "active_reservation" | "order_history" | "sale_history" | "dependencies" | "configuration" | "unknown";
};

type PermanentProductDeleteRpcResult = {
  status?: unknown;
  cloudinary_public_ids?: unknown;
};

class ProductFormError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProductFormError";
  }
}

// Lee un campo de formulario como texto limpio.
function getText(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

type StockBaseline = { stock: number; variants: { id: string; stock: number; isActive: boolean }[] };

function readStockBaseline(formData: FormData): StockBaseline | undefined {
  const raw = getText(formData, "stockBaseline");
  if (!raw) return undefined;
  let baseline: StockBaseline;
  try {
    baseline = JSON.parse(raw);
  } catch {
    throw new ProductFormError("Vuelve a abrir el producto para comprobar su stock.");
  }
  if (!baseline || !Number.isSafeInteger(baseline.stock) || baseline.stock < 0 || !Array.isArray(baseline.variants)
    || baseline.variants.some((variant) => !variant || typeof variant.id !== "string"
      || !Number.isSafeInteger(variant.stock) || variant.stock < 0 || typeof variant.isActive !== "boolean")) {
    throw new ProductFormError("Vuelve a abrir el producto para comprobar su stock.");
  }
  return baseline;
}

function requireTextLength(value: string, label: string, maximum: number) {
  if ([...value].length > maximum) {
    throw new ProductFormError(`${label} supera el máximo de ${maximum} caracteres.`);
  }
  return value;
}

function requireUuid(value: string, label: string) {
  if (!UUID_PATTERN.test(value)) throw new ProductFormError(`${label} no válido.`);
  return value;
}

// Invalida cache publica despues de cambios que afectan la tienda.
function revalidatePublicProducts() {
  updateTag("products");
  revalidatePath("/");
  revalidatePath("/productos");
  revalidatePath("/productos/[...slug]", "page");
  revalidatePath("/producto/[slug]", "page");
}

// Extrae el ID de YouTube desde un ID directo o desde URLs comunes.
function getYouTubeVideoId(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
      return url.pathname.split("/").filter(Boolean)[0] ?? null;
    }

    if (host.endsWith("youtube.com")) {
      const watchId = url.searchParams.get("v");
      if (watchId) {
        return watchId;
      }

      const parts = url.pathname.split("/").filter(Boolean);
      const videoPath = ["embed", "shorts", "live"].find((segment) =>
        parts.includes(segment),
      );
      if (videoPath) {
        return parts[parts.indexOf(videoPath) + 1] ?? null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

// Resuelve la ruta flexible del catalogo y conserva columnas antiguas cuando existen.
async function resolveFlexibleProductRelations(
  supabase: AdminClient,
  formData: FormData,
  productId: string,
) {
  const brandName = getText(formData, "brand");
  const catalogNodeIdInput = getText(formData, "catalogNodeId");
  const catalogNodeId = catalogNodeIdInput.startsWith("fallback-")
    ? ""
    : catalogNodeIdInput;
  let categorySlug = getText(formData, "categorySlug");
  let subcategorySlug = getText(formData, "subcategorySlug");
  let catalogPathSlugs: string[] = [];

  if (catalogNodeId) {
    const { data: nodes, error: nodesError } = await supabase
      .from("catalogo_nodos")
      .select("id, parent_id, slug")
      .eq("activo", true);

    if (nodesError) throw publicServerError("Catalog node validation failed", nodesError, "No se pudo validar el catálogo.");

    const nodeById = new Map((nodes ?? []).map((node) => [node.id, node]));

    if (!nodeById.has(catalogNodeId)) {
      throw new ProductFormError("La categoría seleccionada ya no está disponible.");
    }
    const path = [];
    let current = nodeById.get(catalogNodeId);

    while (current) {
      path.unshift(current);
      current = current.parent_id ? nodeById.get(current.parent_id) : undefined;
    }

    categorySlug = path[0]?.slug ?? categorySlug;
    subcategorySlug = path[1]?.slug ?? subcategorySlug;
    catalogPathSlugs = path.map((node) => node.slug);
    if (catalogPathSlugs[0] === "senuelos" && path.length === 2 && ["para-rio", "para-mar"].includes(catalogPathSlugs[1])) {
      throw new ProductFormError("Selecciona Spinning, Casting, Jigging o Trolling como clasificación. Para río y Para mar se asignan automáticamente para la búsqueda.");
    }
  }

  const [brandResult, categoryResult] = await Promise.all([
    supabase.from("marcas").select("id, activa").eq("nombre", brandName).maybeSingle(),
    supabase.from("categorias").select("id").eq("slug", categorySlug).maybeSingle(),
  ]);
  const { data: brand, error: brandError } = brandResult;
  const { data: category, error: categoryError } = categoryResult;

  if (brandError || categoryError) {
    throw publicServerError("Catalog relation validation failed", brandError ?? categoryError, "No se pudo validar el catálogo.");
  }

  if (!catalogNodeId || !category || !brand) {
    throw new ProductFormError("Selecciona una categoría y una marca válidas.");
  }

  if (!brand.activa) {
    if (!productId) {
      throw new ProductFormError("La marca seleccionada ya no está disponible.");
    }

    const { data: currentProduct, error: currentProductError } = await supabase
      .from("productos")
      .select("marca_id")
      .eq("id", productId)
      .maybeSingle();

    if (currentProductError) {
      throw publicServerError(
        "Inactive product brand validation failed",
        currentProductError,
        "No se pudo validar la marca actual.",
      );
    }
    if (currentProduct?.marca_id !== brand.id) {
      throw new ProductFormError("La marca seleccionada ya no está disponible.");
    }
  }

  const { data: subcategory, error: subcategoryError } = await supabase
    .from("subcategorias")
    .select("id")
    .eq("categoria_id", category.id)
    .eq("slug", subcategorySlug)
    .maybeSingle();

  if (subcategoryError) throw publicServerError("Subcategory validation failed", subcategoryError, "No se pudo validar la subcategoría.");

  return {
    brandId: brand?.id ?? null,
    categoryId: category?.id ?? null,
    subcategoryId: subcategory?.id ?? null,
    catalogNodeId: catalogNodeId || null,
    categorySlug,
    isCurrican: catalogPathSlugs.includes("curricanes"),
  };
}

type PreparedProductImages = {
  files: File[];
  existingImages: Array<{ id: string; principal: boolean; variante_id?: string | null; color?: string | null }>;
  colors: string[];
  variantIds: string[];
};

function getNewImageColors(formData: FormData, imageCount: number) {
  const rawColors = getText(formData, "newImageColors");
  if (!rawColors) return Array.from({ length: imageCount }, () => "");

  let colors: unknown;
  try {
    colors = JSON.parse(rawColors);
  } catch {
    throw new ProductFormError("Los colores de las imágenes no tienen un formato válido.");
  }

  if (!Array.isArray(colors) || colors.length !== imageCount) {
    throw new ProductFormError("Los colores de las imágenes no coinciden con los archivos seleccionados.");
  }

  return colors.map((color, index) =>
    requireTextLength(String(color ?? "").trim(), `El color de la imagen ${index + 1}`, 80),
  );
}

function getNewImageVariantIds(formData: FormData, imageCount: number) {
  const rawVariantIds = getText(formData, "newImageVariantIds");
  if (!rawVariantIds) return Array.from({ length: imageCount }, () => "");

  let variantIds: unknown;
  try {
    variantIds = JSON.parse(rawVariantIds);
  } catch {
    throw new ProductFormError("Las variantes de las imágenes no tienen un formato válido.");
  }

  if (!Array.isArray(variantIds) || variantIds.length !== imageCount) {
    throw new ProductFormError("Las variantes de las imágenes no coinciden con los archivos seleccionados.");
  }

  return variantIds.map((variantId, index) => {
    const value = String(variantId ?? "").trim().replace(/^new-/, "");
    if (value && !UUID_PATTERN.test(value)) {
      throw new ProductFormError(`La variante de la imagen ${index + 1} no es válida.`);
    }
    return value;
  });
}

// Ejecuta todas las validaciones locales de las imágenes antes de modificar el
// producto, evitando que un envío inválido deje cambios parciales.
async function prepareProductImages(
  supabase: AdminClient,
  productId: string | null,
  formData: FormData,
  variants: VariantInput[],
  singleImagePerColor: boolean,
): Promise<PreparedProductImages> {
  const files = formData
    .getAll("images")
    .filter((file): file is File => file instanceof File && file.size > 0);

  if (!files.length) {
    if (!productId) throw new ProductFormError("Agrega al menos una foto para crear el producto.");
    return { files, existingImages: [], colors: [], variantIds: [] };
  }

  try {
    await validateProductImageFiles(files);
  } catch (error) {
    throw new ProductFormError(
      error instanceof Error ? error.message : "No se pudieron validar las imágenes.",
    );
  }

  const variantIds = getNewImageVariantIds(formData, files.length);
  const colors = getNewImageColors(formData, files.length);
  let existingImages: PreparedProductImages["existingImages"] = [];
  if (productId) {
    const result = await supabase.from("producto_imagenes")
      .select("id, principal, variante_id, color")
      .eq("producto_id", productId).eq("activo", true);
    if (result.error) {
      throw publicServerError("Product image lookup failed", result.error, "No se pudieron validar las imágenes.");
    }
    existingImages = result.data ?? [];
  }

  try {
    const submitted = new Map(variants.map((variant) => [String(variant.id ?? "").trim().replace(/^new-/, ""), variant]));
    for (const [index, id] of variantIds.entries()) {
      const variant = submitted.get(id);
      if (id && !variant) throw new Error(`El color de la foto ${index + 1} no está en este producto.`);
      if (singleImagePerColor && variant) colors[index] = String(variant.attributes?.color ?? variant.name ?? "").trim();
    }
    if (singleImagePerColor) {
      validateColorImageSelection(
        existingImages.map((image) => ({ variantId: image.variante_id ?? undefined, color: image.color ?? undefined })),
        variantIds.map((variantId, index) => ({ variantId, color: colors[index] })),
      );
    }
    validateProductImageCount(existingImages.length, files.length);
  } catch (error) {
    throw new ProductFormError(error instanceof Error ? error.message : "No hay espacio para más imágenes.");
  }

  return { files, existingImages, colors, variantIds };
}

// Sube imágenes ya validadas a Cloudinary y registra sus filas en Supabase.
async function uploadImagesForProduct(
  supabase: AdminClient,
  productId: string,
  formData: FormData,
  userId: string,
  preparedImages: PreparedProductImages,
) {
  const { files, existingImages, colors: imageColors, variantIds: imageVariantIds } = preparedImages;

  if (!files.length) {
    return;
  }

  const productName = getText(formData, "name");
  const hasImages = existingImages.length > 0;
  const previousMainImageId = existingImages.find((image) => image.principal)?.id;
  const mainImageIndexInput = getText(formData, "mainImageIndex");
  const selectedMainImageIndex = Number(mainImageIndexInput);
  const mainImageIndex =
    mainImageIndexInput !== "" &&
    Number.isInteger(selectedMainImageIndex) &&
    selectedMainImageIndex >= 0 &&
    selectedMainImageIndex < files.length
      ? selectedMainImageIndex
      : hasImages
        ? -1
        : 0;
  const rows = [];
  const uploadedPublicIds: string[] = [];

  try {
    const submittedVariantIds = Array.from(
      new Set(imageVariantIds.filter((variantId) => Boolean(variantId))),
    );
    if (submittedVariantIds.length) {
      const { data: matchingVariants, error: matchingVariantsError } = await supabase
        .from("producto_variantes")
        .select("id")
        .eq("producto_id", productId)
        .in("id", submittedVariantIds);

      if (matchingVariantsError) {
        throw publicServerError(
          "Product image variant validation failed",
          matchingVariantsError,
          "No se pudieron validar los colores de las imágenes.",
        );
      }
      if ((matchingVariants?.length ?? 0) !== submittedVariantIds.length) {
        throw new ProductFormError("Una imagen está vinculada a un color que no pertenece al producto.");
      }
    }

    for (const [index, file] of files.entries()) {
      const result = await uploadProductImage(file);
      uploadedPublicIds.push(result.public_id);
      if (
        result.resource_type !== "image" ||
        result.bytes > MAX_PRODUCT_IMAGE_BYTES ||
        result.width > MAX_PRODUCT_IMAGE_DIMENSION ||
        result.height > MAX_PRODUCT_IMAGE_DIMENSION
      ) {
        throw new ProductFormError("Cloudinary rechazó una imagen por tamaño o dimensiones.");
      }
      rows.push({
        producto_id: productId,
        cloudinary_public_id: result.public_id,
        cloudinary_secure_url: result.secure_url,
        cloudinary_url: result.url,
        cloudinary_version: result.version,
        cloudinary_signature: result.signature,
        cloudinary_format: result.format,
        cloudinary_resource_type: result.resource_type,
        cloudinary_width: result.width,
        cloudinary_height: result.height,
        cloudinary_bytes: result.bytes,
        alt: productName,
        color: imageColors[index] || null,
        variante_id: imageVariantIds[index] || null,
        orden: existingImages.length + index,
        principal: index === mainImageIndex,
        activo: true,
        creado_por: userId,
        actualizado_por: userId,
      });
    }

    if (hasImages && mainImageIndex >= 0) {
      const { error } = await supabase
        .from("producto_imagenes")
        .update({ principal: false, actualizado_por: userId })
        .eq("producto_id", productId)
        .eq("activo", true);

      if (error) throw publicServerError("Product main image reset failed", error, "No se pudo preparar la imagen principal.");
    }

    const { error } = await supabase.from("producto_imagenes").insert(rows);
    if (error) throw publicServerError("Product image insert failed", error, "No se pudieron guardar las imágenes.");
  } catch (error) {
    if (previousMainImageId && mainImageIndex >= 0) {
      await supabase
        .from("producto_imagenes")
        .update({ principal: true, actualizado_por: userId })
        .eq("id", previousMainImageId);
    }

    await Promise.allSettled(uploadedPublicIds.map((publicId) => deleteCloudinaryImage(publicId)));
    throw error;
  }
}

async function clearProductImageVariantLinks(
  supabase: AdminClient,
  productId: string,
  userId: string,
) {
  const { error } = await supabase
    .from("producto_imagenes")
    .update({
      color: null,
      variante_id: null,
      actualizado_por: userId,
    })
    .eq("producto_id", productId)
    .or("color.not.is.null,variante_id.not.is.null");

  if (error) {
    throw publicServerError(
      "Product image variant links clear failed",
      error,
      "No se pudieron desvincular las imágenes de las variantes.",
    );
  }
}

type VariantInput = {
  id?: string;
  name?: string;
  description?: string;
  attributes?: Record<string, unknown>;
  image?: string;
  sku?: string;
  price?: number;
  offerPrice?: number | null;
  additionalPrice?: number;
  stock?: number;
  isActive?: boolean;
  sortOrder?: number;
};

function parseOfferPrice(
  value: number | string | null | undefined,
  regularPrice: number,
  label: string,
) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }

  const offerPrice = Number(value);
  if (!Number.isFinite(offerPrice) || offerPrice <= 0 || offerPrice >= regularPrice) {
    throw new ProductFormError(`${label} debe ser mayor que cero y menor que el precio normal.`);
  }

  return offerPrice;
}

type ProductAttributeInput = {
  attributeId?: string;
  value?: string;
};

// Valida las especificaciones antes de guardar el producto. Nunca acepta
// atributos de otra categoría, aunque alguien manipule el formulario manualmente.
async function prepareProductAttributes(
  supabase: AdminClient,
  catalogNodeId: string | null,
  formData: FormData,
  usesVariantAttributes: boolean,
) {
  // Cuando existen opciones, sus atributos son la única fuente técnica del producto.
  if (usesVariantAttributes) return [];

  const rawAttributes = getText(formData, "attributes");
  let submitted: ProductAttributeInput[] = [];

  try {
    submitted = rawAttributes ? JSON.parse(rawAttributes) : [];
  } catch {
    throw new ProductFormError("Las características del producto no tienen un formato válido.");
  }

  if (!Array.isArray(submitted)) {
    throw new ProductFormError("Las características del producto no tienen un formato válido.");
  }

  const [{ data: definitions, error: definitionsError }, { data: nodes, error: nodesError }] =
    await Promise.all([
      supabase
        .from("catalogo_atributos")
        .select("id, catalogo_nodo_id, obligatorio")
        .eq("activo", true),
      supabase.from("catalogo_nodos").select("id, parent_id, slug"),
    ]);

  if (definitionsError || nodesError) {
    throw publicServerError("Product attribute definitions failed", definitionsError ?? nodesError, "No se pudieron validar las características.");
  }

  const nodeById = new Map((nodes ?? []).map((node) => [node.id, node]));
  const selectedCatalogPath = [];
  let current = catalogNodeId ? nodeById.get(catalogNodeId) : undefined;
  while (current) {
    selectedCatalogPath.unshift(current);
    if (!current.parent_id) break;
    current = nodeById.get(current.parent_id);
  }
  const rootNodeId = selectedCatalogPath[0]?.id ?? catalogNodeId;

  if (isLureAccessoryPath(selectedCatalogPath)) return [];

  const allowedDefinitions = (definitions ?? []).filter(
    (definition) => definition.catalogo_nodo_id === rootNodeId,
  );
  const allowedById = new Map(allowedDefinitions.map((definition) => [definition.id, definition]));
  const normalized = submitted.map((attribute) => ({
    attributeId: String(attribute.attributeId ?? "").trim(),
    value: String(attribute.value ?? "").trim(),
  }));

  if (
    normalized.some(
      (attribute) =>
        !attribute.attributeId ||
        !allowedById.has(attribute.attributeId) ||
        !attribute.value ||
        attribute.value.length > 120,
    )
  ) {
    throw new ProductFormError("Una característica no corresponde a la categoría seleccionada.");
  }

  const submittedIds = new Set(normalized.map((attribute) => attribute.attributeId));
  const missingRequired = allowedDefinitions.some(
    (definition) => definition.obligatorio && !submittedIds.has(definition.id),
  );
  if (missingRequired) {
    throw new ProductFormError("Completa las características requeridas para esta categoría.");
  }

  return normalized;
}

async function saveProductAttributes(
  supabase: AdminClient,
  productId: string,
  attributes: Awaited<ReturnType<typeof prepareProductAttributes>>,
) {

  const { error: deleteError } = await supabase
    .from("producto_atributos")
    .delete()
    .eq("producto_id", productId);
  if (deleteError) throw publicServerError("Product attributes replace failed", deleteError, "No se pudieron actualizar las características.");

  if (attributes.length) {
    const { error: insertError } = await supabase.from("producto_atributos").insert(
      attributes.map((attribute) => ({
        producto_id: productId,
        atributo_id: attribute.attributeId,
        valor: attribute.value,
      })),
    );
    if (insertError) throw publicServerError("Product attributes insert failed", insertError, "No se pudieron guardar las características.");
  }
}

function getRemovedVariantIds(formData: FormData): string[] {
  let ids: unknown;
  try {
    ids = JSON.parse(getText(formData, "removedVariantIds") || "[]");
  } catch {
    throw new ProductFormError("Los colores u opciones que quieres quitar no tienen un formato válido.");
  }
  if (!Array.isArray(ids) || ids.length > 100) {
    throw new ProductFormError("Los colores u opciones que quieres quitar no tienen un formato válido.");
  }
  return [...new Set(ids.map((id) => requireUuid(String(id), "Opción que quieres quitar")))];
}

function getProductVariantInputs(formData: FormData): VariantInput[] {
  let variants: unknown;
  try {
    variants = JSON.parse(getText(formData, "variants") || "[]");
  } catch {
    throw new ProductFormError("Las opciones del producto no tienen un formato válido.");
  }

  if (!Array.isArray(variants) || variants.some((variant) => !variant || typeof variant !== "object" || Array.isArray(variant))) {
    throw new ProductFormError("Las opciones del producto no tienen un formato válido.");
  }
  if (variants.length > 100) throw new ProductFormError("Un producto no puede tener más de cien opciones.");
  return variants;
}

function prepareProductVariants(
  variants: VariantInput[],
  pricing: {
    basePrice: number;
    baseOfferPrice: number | null;
    usesAdditionalPrice: boolean;
    usesColorVariants: boolean;
    usesSizeVariants: boolean;
  },
) {
  const normalized = variants.map((variant, index) => {
    const name = requireTextLength(
      String(variant.name ?? "").trim(),
      `El nombre de la opción ${index + 1}`,
      160,
    );
    const variantDescription = requireTextLength(
      String(variant.description ?? "").trim(),
      `La descripción de la opción ${index + 1}`,
      1_000,
    );
    const variantImage = requireTextLength(
      String(variant.image ?? "").trim(),
      `La imagen de la opción ${index + 1}`,
      2_048,
    );
    const variantSku = requireTextLength(
      String(variant.sku ?? "").trim(),
      `El SKU de la opción ${index + 1}`,
      80,
    );
    const attributeEntries = Object.entries(variant.attributes ?? {});
    const additionalPrice = Number(variant.additionalPrice ?? 0);
    const price = pricing.usesAdditionalPrice
      ? pricing.basePrice + additionalPrice
      : variant.price ?? Number.NaN;
    const stock = variant.stock ?? Number.NaN;

    if (!name) throw new ProductFormError(`Completa el nombre de la opción ${index + 1}.`);
    if (
      (pricing.usesColorVariants || pricing.usesSizeVariants) &&
      !variantSku
    ) {
      throw new ProductFormError(
        `Completa el SKU del ${
          pricing.usesSizeVariants ? "tamaño" : "color"
        } ${index + 1}.`,
      );
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new ProductFormError(`El precio de la opción ${index + 1} no es válido.`);
    }
    if (!Number.isFinite(additionalPrice) || additionalPrice < 0) {
      throw new ProductFormError(`El cargo adicional de la opción ${index + 1} no es válido.`);
    }
    const offerPrice = pricing.usesAdditionalPrice
      ? pricing.baseOfferPrice === null ? null : pricing.baseOfferPrice + additionalPrice
      : parseOfferPrice(
          variant.offerPrice,
          price,
          `El precio de oferta de la opción ${index + 1}`,
        );
    if (!Number.isInteger(stock) || stock < 0) {
      throw new ProductFormError(`El stock de la opción ${index + 1} no es válido.`);
    }

    const id = String(variant.id ?? "").trim().replace(/^new-/, "");

    if (!UUID_PATTERN.test(id)) {
      throw new ProductFormError(`El identificador de la opción ${index + 1} no es válido.`);
    }
    if (attributeEntries.length > 20) {
      throw new ProductFormError(`La opción ${index + 1} contiene demasiados atributos.`);
    }

    const normalizedAttributes = Object.fromEntries(
      attributeEntries.flatMap(([key, value]) => {
        const normalizedKey = String(key).trim();
        const normalizedValue = typeof value === "string" ? value.trim() : "";
        if (!/^[a-z0-9_-]{1,60}$/i.test(normalizedKey)) {
          throw new ProductFormError(`La opción ${index + 1} contiene un atributo no válido.`);
        }
        requireTextLength(
          normalizedValue,
          `Un atributo de la opción ${index + 1}`,
          200,
        );
        if (normalizedKey === "color" && !pricing.usesColorVariants) {
          return [];
        }
        if (
          normalizedKey === VARIANT_MODE_ATTRIBUTE_KEY &&
          !pricing.usesSizeVariants
        ) {
          return [];
        }
        return normalizedValue ? [[normalizedKey, normalizedValue]] : [];
      }),
    );
    if (pricing.usesColorVariants && !String(normalizedAttributes.color ?? "").trim()) {
      throw new ProductFormError(`Completa el nombre del color ${index + 1}.`);
    }
    const size = String(
      normalizedAttributes[SIZE_VARIANT_ATTRIBUTE_KEY] ?? "",
    ).trim();
    if (
      pricing.usesSizeVariants &&
      (!size ||
        normalizedAttributes[VARIANT_MODE_ATTRIBUTE_KEY] !==
          SIZE_VARIANT_MODE_VALUE)
    ) {
      throw new ProductFormError(`Completa el tamaño ${index + 1}.`);
    }

    return {
      id,
      nombre: pricing.usesSizeVariants ? size : name,
      descripcion: variantDescription || null,
      atributos: normalizedAttributes,
      imagen: variantImage || null,
      sku: variantSku || null,
      precio: price,
      precio_oferta: offerPrice,
      precio_adicional: pricing.usesAdditionalPrice ? additionalPrice : null,
      stock,
      activo: variant.isActive !== false,
      orden: index + 1,
    };
  });
  if (pricing.usesSizeVariants) {
    const normalizedSizes = normalized.map((variant) =>
      String(variant.atributos[SIZE_VARIANT_ATTRIBUTE_KEY])
        .trim()
        .toLocaleLowerCase("es"),
    );
    if (new Set(normalizedSizes).size !== normalizedSizes.length) {
      throw new ProductFormError(
        "No puedes repetir el mismo tamaño dentro del producto.",
      );
    }
  }
  if (new Set(normalized.map((variant) => variant.id)).size !== normalized.length) {
    throw new ProductFormError("Una opción del producto está repetida.");
  }
  return normalized;
}

async function saveProductVariants(
  supabase: AdminClient,
  productId: string,
  variants: ReturnType<typeof prepareProductVariants>,
  removedVariantIds: string[],
  baseline?: StockBaseline,
) {
  const { data: storedVariants, error: storedError } = await supabase
    .from("producto_variantes")
    .select("id")
    .eq("producto_id", productId);

  if (storedError) throw publicServerError("Product variants lookup failed", storedError, "No se pudieron validar las variantes.");

  const storedIds = (storedVariants ?? []).map((variant) => variant.id);
  const storedIdSet = new Set(storedIds);
  const existingRows = variants.filter((variant) => storedIdSet.has(variant.id));
  const newRows = variants.filter((variant) => !storedIdSet.has(variant.id));
  const submittedIds = new Set(variants.map((variant) => variant.id));
  // Una pestaña antigua no debe desactivar colores que nunca llegó a mostrar.
  const removedIds = removedVariantIds.filter((id) => storedIdSet.has(id) && !submittedIds.has(id));
  const originalStocks = new Map(baseline?.variants.map((variant) => [variant.id, variant.stock]));

  for (const variant of existingRows) {
    const { id, stock, ...details } = variant;
    const original = originalStocks.get(id);
    const payload = original === stock ? details : { ...details, stock };
    const query = supabase
      .from("producto_variantes")
      .update(payload)
      .eq("id", id)
      .eq("producto_id", productId);
    const checkStock = original !== undefined && original !== stock;
    const result = checkStock ? await query.eq("stock", original).select("id").maybeSingle() : await query;
    if (result.error) {
      await explainVariantSkuConflict(supabase, result.error, variants);
      throw publicServerError("Product variant update failed", result.error, "No se pudo actualizar una variante.");
    }
    if (checkStock && !result.data) {
      throw new ProductFormError("Cambió el stock de una variante. Vuelve a abrir el producto antes de editarlo.");
    }
  }

  if (newRows.length) {
    const { error } = await supabase.from("producto_variantes").insert(
      newRows.map((variant) => ({ ...variant, producto_id: productId })),
    );
    if (error) {
      await explainVariantSkuConflict(supabase, error, variants);
      throw publicServerError("Product variants insert failed", error, "No se pudieron crear las variantes.");
    }
  }

  // Las bajas explícitas se aplican después de guardar las demás opciones.
  if (removedIds.length) {
    const { error } = await supabase.from("producto_variantes")
      .update({ activo: false }).eq("producto_id", productId).in("id", removedIds);
    if (error) throw publicServerError("Product variants deactivate failed", error, "No se pudieron actualizar las variantes.");
  }
}

// Una colisión concurrente conserva un mensaje comprensible aunque ocurra
// después de la comprobación inicial, sin mostrar solo una referencia técnica.
async function explainVariantSkuConflict(
  supabase: AdminClient,
  error: { code?: string; message?: string },
  variants: unknown,
) {
  if (error.code === "23505" && error.message?.includes("producto_variantes_sku_unique")) {
    await validateProductVariantSkus(supabase, variants);
    throw new ProductFormError("No se pudieron guardar las opciones porque uno de sus SKU ya existe. Usa un SKU diferente para cada color o tamaño y vuelve a guardar.");
  }
}

// Un código de color del fabricante puede repetirse entre modelos; el SKU de
// inventario debe ser único en toda la tienda, incluso en opciones inactivas.
async function validateProductVariantSkus(
  supabase: AdminClient,
  submittedVariants: unknown,
) {
  if (!Array.isArray(submittedVariants)) {
    throw new ProductFormError("Las opciones del producto no tienen un formato válido.");
  }
  if (submittedVariants.length > 100) {
    throw new ProductFormError("Un producto no puede tener más de cien opciones.");
  }

  const submitted = submittedVariants.map((variant: unknown) => {
    if (!variant || typeof variant !== "object") {
      throw new ProductFormError("Una opción del producto no tiene un formato válido.");
    }
    const entry = variant as VariantInput;
    return {
      id: String(entry.id ?? "").trim().replace(/^new-/, ""),
      sku: requireTextLength(String(entry.sku ?? "").trim(), "El SKU de una opción", 80),
    };
  }).filter((variant) => variant.sku);

  const skus = new Set<string>();
  for (const variant of submitted) {
    if (skus.has(variant.sku)) {
      throw new ProductFormError(`El SKU «${variant.sku}» está repetido entre las opciones de este producto. Usa un SKU diferente para cada color o tamaño.`);
    }
    skus.add(variant.sku);
  }
  if (!skus.size) return;

  const { data: existing, error } = await supabase
    .from("producto_variantes")
    .select("id, producto_id, nombre, sku, producto:productos(nombre)")
    .in("sku", [...skus]);
  if (error) {
    throw publicServerError("Falló la validación de SKU de variantes", error, "No se pudo comprobar si los SKU de las opciones están disponibles.");
  }

  const conflict = existing?.find((row) =>
    submitted.some((variant) => variant.sku === row.sku && variant.id !== row.id),
  );
  if (conflict) {
    const relation = conflict.producto;
    const product = Array.isArray(relation) ? relation[0] : relation;
    const productName = product?.nombre ? ` del producto «${product.nombre}»` : " de otro registro";
    throw new ProductFormError(`El SKU «${conflict.sku}» ya está usado en la opción «${conflict.nombre}»${productName}. Usa un SKU único, por ejemplo combinando el modelo y el código del color.`);
  }
}

type ProductIdentity = { productId: string; sku: string; slug: string };

// Comprueba la identidad del producto antes de guardar cualquier cambio. Al
// editar, sus propios códigos siguen siendo válidos.
async function validateProductIdentity(supabase: AdminClient, identity: ProductIdentity) {
  const [skuResult, slugResult] = await Promise.all([
    supabase.from("productos").select("id, nombre, sku").eq("sku", identity.sku).maybeSingle(),
    supabase.from("productos").select("id, nombre, slug").eq("slug", identity.slug).maybeSingle(),
  ]);
  if (skuResult.error || slugResult.error) {
    throw publicServerError("Falló la comprobación de duplicados del producto", skuResult.error ?? slugResult.error, "No se pudo comprobar si el SKU y el enlace del producto están disponibles. Vuelve a intentar.");
  }
  if (skuResult.data && skuResult.data.id !== identity.productId) {
    throw new ProductFormError(`El SKU «${identity.sku}» ya pertenece al producto «${skuResult.data.nombre}». Usa otro SKU o edita el producto existente.`);
  }
  if (slugResult.data && slugResult.data.id !== identity.productId) {
    throw new ProductFormError(`Ya existe el producto «${slugResult.data.nombre}» con el mismo enlace. Revisa ese producto o cambia el nombre del nuevo para generar un enlace diferente.`);
  }
}

// Traduce también una duplicidad que aparezca entre la comprobación y el
// guardado, por ejemplo si dos administradores envían el mismo SKU a la vez.
async function explainProductIdentityConflict(
  supabase: AdminClient,
  error: { code?: string; message?: string },
  identity: ProductIdentity,
) {
  if (error.code !== "23505") return;
  await validateProductIdentity(supabase, identity);
  if (error.message?.includes("productos_sku_key")) {
    throw new ProductFormError(`El SKU «${identity.sku}» ya está usado en otro producto. Usa un SKU diferente y vuelve a guardar.`);
  }
  if (error.message?.includes("productos_slug_key")) {
    throw new ProductFormError("Ya existe un producto con el mismo enlace. Revisa el producto existente o cambia el nombre del nuevo para generar un enlace diferente.");
  }
  throw new ProductFormError("Ya existe un producto con esos datos. Revisa el SKU y el nombre antes de volver a guardar.");
}

// Crea o actualiza un producto completo. Los errores esperados se convierten
// en estado de formulario en la acción pública que aparece más abajo.
async function persistProduct(
  formData: FormData,
  onProductPersisted: (productId: string) => void,
) {
  const { supabase, userId } = await requireAdmin("catalog.write");
  const productId = getText(formData, "productId");
  const name = getText(formData, "name");
  const slug = getText(formData, "slug");
  const sku = getText(formData, "sku");
  const description = getText(formData, "description");

  if (productId) requireUuid(productId, "Producto");
  if (!name || !slug || !sku || !description) {
    throw new ProductFormError("Completa nombre, slug, SKU y descripción del producto.");
  }
  requireTextLength(name, "El nombre", 160);
  requireTextLength(slug, "El slug", 180);
  requireTextLength(sku, "El SKU", 80);
  requireTextLength(description, "La descripción", 5_000);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ProductFormError("El slug del producto no es válido.");
  }

  const identity = { productId, sku, slug };
  await validateProductIdentity(supabase, identity);
  const relations = await resolveFlexibleProductRelations(supabase, formData, productId);
  const baseOptionNameInput = getText(formData, "baseOptionName");
  const baseOptionName = relations.isCurrican
    ? requireTextLength(
        baseOptionNameInput,
        "El nombre de la opción base",
        MAX_PRODUCT_BASE_OPTION_NAME_LENGTH,
      )
    : null;
  if (relations.isCurrican && !baseOptionName) {
    throw new ProductFormError("Completa el nombre de la opción base.");
  }
  const features = getText(formData, "features")
    .split("\n")
    .map((feature) => feature.trim())
    .filter(Boolean);
  if (features.length > 30) {
    throw new ProductFormError("Un producto no puede tener más de treinta características.");
  }
  features.forEach((feature) => requireTextLength(feature, "Una característica", 300));
  const priceInput = getText(formData, "price");
  const stockInput = getText(formData, "stock");
  let price = Number(priceInput);
  let stock = Number(stockInput);
  const submittedVariants = getProductVariantInputs(formData);
  const hasVariants = submittedVariants.length > 0;
  const usesCurricanPricing = relations.isCurrican;
  const variantMode = getText(formData, "variantMode");
  if (
    variantMode !== "options" &&
    variantMode !== "color" &&
    variantMode !== "size"
  ) {
    throw new ProductFormError("Selecciona una forma válida de administrar las opciones.");
  }
  const usesColorVariants = variantMode === "color" && !relations.isCurrican;
  const usesSizeVariants = variantMode === "size" && !relations.isCurrican;
  const usesCalculatedVariants = usesColorVariants || usesSizeVariants;

  if (usesCalculatedVariants && !hasVariants) {
    const variant = usesSizeVariants ? "tamaño" : "color";
    throw new ProductFormError(`Agrega por lo menos un ${variant} con su SKU, precio y stock.`);
  }

  if (!usesCalculatedVariants) {
    if (!productId && (!priceInput || !stockInput)) {
      throw new ProductFormError("Completa el precio y el stock en Opciones para crear el producto.");
    }
    if (!Number.isFinite(price) || price < 0) throw new ProductFormError("El precio del producto no es válido.");
    if (!Number.isInteger(stock) || stock < 0) throw new ProductFormError("El stock del producto no es válido.");
  }

  const offerPrice = hasVariants && !usesCurricanPricing
    ? null
    : parseOfferPrice(getText(formData, "offerPrice"), price, "El precio de oferta");
  const preparedVariants = prepareProductVariants(submittedVariants, {
    basePrice: price,
    baseOfferPrice: offerPrice,
    usesAdditionalPrice: usesCurricanPricing,
    usesColorVariants,
    usesSizeVariants,
  });
  if (usesCalculatedVariants) {
    const summary = getAutomaticVariantSummary(preparedVariants.map((variant) => ({
      price: variant.precio,
      stock: variant.stock,
      isActive: variant.activo,
    })));
    price = summary.price;
    stock = summary.stock;
  }

  await validateProductVariantSkus(supabase, submittedVariants);
  const removedVariantIds = getRemovedVariantIds(formData);
  const preparedImages = await prepareProductImages(
    supabase,
    productId || null,
    formData,
    submittedVariants,
    usesColorVariants && relations.categorySlug === "senuelos",
  );
  const preparedAttributes = await prepareProductAttributes(
    supabase,
    relations.catalogNodeId,
    formData,
    hasVariants && !usesCurricanPricing && !usesCalculatedVariants,
  );

  const baseline = productId ? readStockBaseline(formData) : undefined;
  const originalStock = baseline && usesCalculatedVariants
    ? baseline.variants.filter((variant) => variant.isActive).reduce((total, variant) => total + variant.stock, 0)
    : baseline?.stock;
  const shouldWriteStock = originalStock !== stock;
  const payload = {
    categoria_id: relations.categoryId,
    subcategoria_id: relations.subcategoryId,
    marca_id: relations.brandId,
    slug,
    nombre: name,
    sku,
    precio: price,
    precio_oferta: offerPrice,
    nombre_opcion_base: baseOptionName,
    ...(shouldWriteStock ? { stock } : {}),
    descripcion: description,
    caracteristicas: features,
    youtube_video_id: getYouTubeVideoId(getText(formData, "youtubeVideoId")),
    destacado: formData.get("isFeatured") === "on",
    activo: formData.get("isActive") === "on",
    actualizado_por: userId,
  };
  const flexiblePayload = relations.catalogNodeId
    ? { ...payload, catalogo_nodo_id: relations.catalogNodeId }
    : payload;

  let savedProductId: string;
  if (productId) {
    const update = supabase
      .from("productos")
      .update(flexiblePayload)
      .eq("id", productId);
    const checkStock = baseline && shouldWriteStock;
    const { data, error } = await (checkStock ? update.eq("stock", baseline.stock) : update).select("id").maybeSingle();
    if (error) await explainProductIdentityConflict(supabase, error, identity);
    if (!error && !data && checkStock) throw new ProductFormError("El stock cambió. Vuelve a abrir el producto antes de editarlo.");
    if (error || !data) throw publicServerError("Product update failed", error, "No se pudo actualizar el producto.");
    savedProductId = data.id;
  } else {
    const { data, error } = await supabase
      .from("productos")
      .insert({ ...flexiblePayload, creado_por: userId })
      .select("id")
      .single();

    if (error || !data) {
      if (error) await explainProductIdentityConflict(supabase, error, identity);
      throw publicServerError("Product creation failed", error, "No se pudo crear el producto.");
    }

    savedProductId = data.id;
  }

  onProductPersisted(savedProductId);
  await saveProductVariants(supabase, savedProductId, preparedVariants, removedVariantIds, baseline);
  if (!usesColorVariants) {
    await clearProductImageVariantLinks(supabase, savedProductId, userId);
  } else if (productId) {
    await saveExistingImageVariants(supabase, savedProductId, formData, userId, relations.categorySlug === "senuelos");
  }
  await saveProductAttributes(supabase, savedProductId, preparedAttributes);
  await uploadImagesForProduct(supabase, savedProductId, formData, userId, preparedImages);

  revalidatePublicProducts();
  revalidatePath("/admin/productos");
}

// Los rechazos normales del formulario vuelven a la misma pantalla. Solo los
// fallos inesperados se registran con una referencia segura.
export async function saveProduct(
  _previousState: ProductActionState,
  formData: FormData,
): Promise<ProductActionState> {
  let persistedProductId = getText(formData, "productId") || undefined;
  try {
    await persistProduct(formData, (productId) => {
      persistedProductId = productId;
    });
  } catch (error) {
    if (error instanceof ProductFormError || error instanceof PublicServerError) {
      return { status: "error", message: error.message, productId: persistedProductId };
    }

    const correlationId = reportServerError("Unexpected product save failure", error);
    return {
      status: "error",
      message: `No se pudo guardar el producto. Intenta nuevamente. Referencia: ${correlationId}`,
      productId: persistedProductId,
    };
  }

  redirect("/admin/productos");
}

// Activa o desactiva un producto sin eliminarlo.
export async function toggleProductActive(formData: FormData) {
  const { supabase, userId } = await requireAdmin("catalog.write");
  const id = requireUuid(getText(formData, "id"), "Producto");
  const active = getText(formData, "active") === "true";

  const { data, error } = await supabase
    .from("productos")
    .update({ activo: !active, actualizado_por: userId })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) throw publicServerError("Product active state update failed", error, "No se pudo actualizar el producto.");

  revalidatePublicProducts();
  revalidatePath("/admin/productos");
}

// Elimina un producto inactivo solo si no forma parte del historial comercial.
export async function deleteProductPermanently(
  formData: FormData,
): Promise<PermanentProductDeleteResult> {
  try {
    const { supabase } = await requireAdmin("catalog.write");
    if (getText(formData, "confirmation").toLocaleUpperCase("es") !== "ELIMINAR") {
      return { status: "error", reason: "confirmation", message: "Escribe ELIMINAR para confirmar el borrado definitivo del producto." };
    }
    const id = requireUuid(getText(formData, "id"), "Producto");

    const { data, error } = await supabase.rpc("eliminar_producto_inactivo", {
      producto_id_input: id,
    });

    if (error) {
      reportServerError("Falló la eliminación definitiva del producto", error);
      if (["42P01", "42883", "PGRST202", "PGRST205"].includes(error.code)) {
        return {
          status: "error", reason: "configuration",
          message: "No se pudo comprobar si el producto tiene relaciones porque hay un problema en la configuración de la eliminación. El producto se conserva; hay que reparar esa comprobación antes de volver a intentar.",
        };
      }
      if (error.code === "23503") {
        return {
          status: "error", reason: "dependencies",
          message: "El producto está asociado a otros registros y no se puede eliminar. Consérvalo inactivo mientras se revisan esas relaciones.",
        };
      }
      return {
        status: "error", reason: "unknown",
        message: "No pudimos confirmar la eliminación. Actualiza el listado para comprobar si el producto sigue allí antes de volver a intentar.",
      };
    }

    const result =
      data && typeof data === "object" && !Array.isArray(data)
        ? (data as PermanentProductDeleteRpcResult)
        : {};

    if (result.status === "not_found") {
      return { status: "error", reason: "not_found", message: "El producto ya no existe. Actualiza el listado de productos." };
    }

    if (result.status === "active") {
      return {
        status: "error",
        reason: "active",
        message: "Desactiva el producto antes de eliminarlo definitivamente.",
      };
    }

    if (result.status === "active_reservation") {
      return {
        status: "error",
        reason: "active_reservation",
        message: "No se puede eliminar porque tiene unidades reservadas para una compra en curso. El producto se conserva; vuelve a comprobar cuando termine o se libere la reserva.",
      };
    }

    if (result.status === "order_history") {
      return {
        status: "error",
        reason: "order_history",
        message: "No se puede eliminar porque está asociado a un pedido de un cliente. Se conserva para mantener el historial de compras; puedes dejarlo inactivo para retirarlo de la tienda.",
      };
    }

    if (result.status === "sale_history") {
      return {
        status: "error",
        reason: "sale_history",
        message: "No se puede eliminar porque está asociado a una venta del local. Se conserva para mantener el historial de ventas; puedes dejarlo inactivo.",
      };
    }

    if (result.status !== "deleted") {
      reportServerError("La eliminación devolvió un resultado no reconocido", result);
      return {
        status: "error", reason: "unknown",
        message: "El sistema no devolvió un resultado que permita confirmar la eliminación. Actualiza el listado para comprobar si el producto sigue allí antes de volver a intentar.",
      };
    }

    const publicIds = Array.isArray(result.cloudinary_public_ids)
      ? result.cloudinary_public_ids.filter(
          (publicId): publicId is string =>
            typeof publicId === "string" && publicId.length > 0,
        )
      : [];
    const cleanupResults = await Promise.allSettled(
      publicIds.map((publicId) => deleteCloudinaryImage(publicId)),
    );
    const cleanupFailure = cleanupResults.find(
      (cleanupResult) => cleanupResult.status === "rejected",
    );

    try {
      revalidatePublicProducts();
      revalidatePath("/admin/productos");
    } catch (cacheError) {
      reportServerError("El producto se eliminó pero no se pudo actualizar el listado", cacheError);
      return {
        status: "warning", reason: "deleted",
        message: "El producto se eliminó correctamente. Actualiza el listado para ver el resultado.",
      };
    }

    if (cleanupFailure?.status === "rejected") {
      reportServerError(
        "Cloudinary cleanup after permanent product delete failed",
        cleanupFailure.reason,
      );
      return {
        status: "warning",
        reason: "deleted",
        message: "El producto se eliminó correctamente. Algunas imágenes almacenadas aún requieren limpieza.",
      };
    }

    return {
      status: "success", reason: "deleted",
      message: "Producto eliminado correctamente. Se comprobó que no tenía pedidos, ventas ni reservas de stock que impidieran el borrado. También se eliminaron sus variantes, atributos e imágenes asociadas.",
    };
  } catch (error) {
    if (error instanceof ProductFormError || error instanceof PublicServerError) {
      return { status: "error", reason: "unknown", message: error.message };
    }

    reportServerError("Error inesperado al eliminar el producto", error);
    if (error instanceof Error && ["No autenticado.", "No autorizado.", "Se requiere verificacion en dos pasos."].includes(error.message)) {
      return {
        status: "error", reason: "unknown",
        message: "Tu sesión no tiene autorización para eliminar productos. Inicia sesión con una cuenta administradora y completa la verificación en dos pasos.",
      };
    }
    return {
      status: "error", reason: "unknown",
      message: "No pudimos completar la comprobación ni confirmar la eliminación. Actualiza el listado antes de volver a intentar.",
    };
  }
}

// Marca una imagen existente como principal.
export async function setMainImage(productId: string, imageId: string) {
  const { supabase, userId } = await requireAdmin("catalog.write");
  requireUuid(productId, "Producto");
  requireUuid(imageId, "Imagen");

  const { data: target, error: targetError } = await supabase
    .from("producto_imagenes")
    .select("id, principal")
    .eq("id", imageId)
    .eq("producto_id", productId)
    .eq("activo", true)
    .maybeSingle();

  if (targetError || !target) {
    throw publicServerError("Product image target lookup failed", targetError, "No se pudo validar la imagen.");
  }

  if (target.principal) return;

  const { data: previousMain, error: previousMainError } = await supabase
    .from("producto_imagenes")
    .select("id")
    .eq("producto_id", productId)
    .eq("activo", true)
    .eq("principal", true)
    .maybeSingle();

  if (previousMainError) throw publicServerError("Previous main image lookup failed", previousMainError, "No se pudo validar la imagen principal.");

  const { error: clearError } = await supabase
    .from("producto_imagenes")
    .update({ principal: false, actualizado_por: userId })
    .eq("producto_id", productId)
    .eq("activo", true);

  if (clearError) throw publicServerError("Main image clear failed", clearError, "No se pudo actualizar la imagen principal.");

  const { data: updated, error: updateError } = await supabase
    .from("producto_imagenes")
    .update({ principal: true, actualizado_por: userId })
    .eq("id", imageId)
    .eq("producto_id", productId)
    .eq("activo", true)
    .select("id")
    .maybeSingle();

  if (updateError || !updated) {
    if (previousMain) {
      await supabase
        .from("producto_imagenes")
        .update({ principal: true, actualizado_por: userId })
        .eq("id", previousMain.id);
    }

    throw publicServerError("Main image promotion failed", updateError, "No se pudo actualizar la imagen principal.");
  }

  revalidatePublicProducts();
  revalidatePath("/admin/productos");
  revalidatePath(`/admin/productos/${productId}/editar`);
}

// Guarda la etiqueta de color de una imagen para los señuelos con presentaciones por color.
export async function setProductImageColor(productId: string, imageId: string, color: string) {
  const { supabase, userId } = await requireAdmin("catalog.write");
  requireUuid(productId, "Producto");
  requireUuid(imageId, "Imagen");
  const normalizedColor = requireTextLength(color.trim(), "El color", 80);

  const { data, error } = await supabase
    .from("producto_imagenes")
    .update({ color: normalizedColor || null, actualizado_por: userId })
    .eq("id", imageId)
    .eq("producto_id", productId)
    .eq("activo", true)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    throw publicServerError("Product image color update failed", error, "No se pudo actualizar el color de la imagen.");
  }

  revalidatePublicProducts();
  revalidatePath(`/admin/productos/${productId}/editar`);
}

// Valida siempre la pertenencia de la imagen y del color al mismo producto.
async function updateProductImageVariant(
  supabase: AdminClient,
  userId: string,
  productId: string,
  imageId: string,
  variantId: string | null,
  singleImagePerColor = true,
) {
  requireUuid(productId, "Producto");
  requireUuid(imageId, "Imagen");

  let color: string | null = null;
  if (variantId) {
    requireUuid(variantId, "Color");
    const { data: variant, error: variantError } = await supabase
      .from("producto_variantes")
      .select("id, nombre, atributos")
      .eq("id", variantId)
      .eq("producto_id", productId)
      .maybeSingle();

    if (variantError || !variant) {
      throw publicServerError(
        "Product image variant lookup failed",
        variantError,
        "No se pudo validar el color seleccionado.",
      );
    }

    const attributes = variant.atributos as Record<string, unknown> | null;
    color = String(attributes?.color ?? variant.nombre).trim() || null;
  }

  if (singleImagePerColor && variantId) {
    const { data: others, error: otherImagesError } = await supabase.from("producto_imagenes")
      .select("id, variante_id, color").eq("producto_id", productId).eq("activo", true).neq("id", imageId);
    if (otherImagesError) throw publicServerError("Product color image lookup failed", otherImagesError, "No se pudo comprobar la foto del color.");
    try {
      validateColorImageSelection(
        (others ?? []).filter((image) => image.id !== imageId).map((image) => ({ variantId: image.variante_id ?? undefined, color: image.color ?? undefined })),
        [{ variantId, color: color ?? undefined }],
      );
    } catch (error) {
      throw new ProductFormError(error instanceof Error ? error.message : "El color ya tiene una foto.");
    }
  }

  const { data, error } = await supabase
    .from("producto_imagenes")
    .update({
      variante_id: variantId,
      color,
      actualizado_por: userId,
    })
    .eq("id", imageId)
    .eq("producto_id", productId)
    .eq("activo", true)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    throw publicServerError(
      "Product image variant update failed",
      error,
      "No se pudo relacionar la imagen con el color.",
    );
  }
}

// Los colores nuevos se guardan antes de vincular las imágenes existentes.
async function saveExistingImageVariants(
  supabase: AdminClient,
  productId: string,
  formData: FormData,
  userId: string,
  singleImagePerColor: boolean,
) {
  const rawAssignments = getText(formData, "existingImageVariants");
  if (!rawAssignments) return;

  let assignments: unknown;
  try {
    assignments = JSON.parse(rawAssignments);
  } catch {
    throw new ProductFormError("Las relaciones entre imágenes y colores no tienen un formato válido.");
  }
  if (!Array.isArray(assignments) || assignments.length > MAX_PRODUCT_IMAGES) {
    throw new ProductFormError("Las relaciones entre imágenes y colores no tienen un formato válido.");
  }

  const normalized = assignments.map((assignment: unknown) => {
    if (!assignment || typeof assignment !== "object") {
      throw new ProductFormError("La relación de una imagen con su color no es válida.");
    }
    const entry = assignment as Record<string, unknown>;
    const imageId = requireUuid(String(entry.imageId ?? ""), "Imagen");
    const variantId = String(entry.variantId ?? "").trim();
    if (variantId) requireUuid(variantId, "Color");
    return { imageId, variantId: variantId || null };
  });

  for (const { imageId, variantId } of normalized) {
    await updateProductImageVariant(supabase, userId, productId, imageId, variantId, singleImagePerColor);
  }
}

// Mantiene disponible la acción individual para imágenes de colores ya guardados.
export async function setProductImageVariant(
  productId: string,
  imageId: string,
  variantId: string | null,
) {
  const { supabase, userId } = await requireAdmin("catalog.write");
  await updateProductImageVariant(supabase, userId, productId, imageId, variantId);
  revalidatePublicProducts();
  revalidatePath(`/admin/productos/${productId}/editar`);
}

// Desactiva una imagen conservando el recurso para permitir recuperación.
export async function deleteProductImage(productId: string, imageId: string) {
  const { supabase, userId } = await requireAdmin("catalog.write");
  requireUuid(productId, "Producto");
  requireUuid(imageId, "Imagen");

  const { data: image, error: imageError } = await supabase
    .from("producto_imagenes")
    .select("id, principal")
    .eq("id", imageId)
    .eq("producto_id", productId)
    .maybeSingle();

  if (imageError) {
    throw publicServerError("Product image delete lookup failed", imageError, "No se pudo validar la imagen.");
  }

  if (!image) {
    throw new ProductFormError("Imagen no encontrada.");
  }

  let nextImageId: string | null = null;
  if (image.principal) {
    const { data: nextImage, error: nextImageError } = await supabase
      .from("producto_imagenes")
      .select("id")
      .eq("producto_id", productId)
      .eq("activo", true)
      .order("orden", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (nextImageError) throw publicServerError("Next product image lookup failed", nextImageError, "No se pudo validar la imagen siguiente.");
    nextImageId = nextImage?.id ?? null;
  }

  const { error } = await supabase
    .from("producto_imagenes")
    .update({ activo: false, principal: false, actualizado_por: userId })
    .eq("id", imageId);

  if (error) {
    throw publicServerError("Product image deactivation failed", error, "No se pudo quitar la imagen.");
  }

  if (nextImageId) {
    const { error: promoteError } = await supabase
      .from("producto_imagenes")
      .update({ principal: true, actualizado_por: userId })
      .eq("id", nextImageId);

    if (promoteError) {
      await supabase
        .from("producto_imagenes")
        .update({ activo: true, principal: true, actualizado_por: userId })
        .eq("id", imageId);
      throw publicServerError("Product image fallback promotion failed", promoteError, "No se pudo actualizar la imagen principal.");
    }
  }

  revalidatePublicProducts();
  revalidatePath("/admin/productos");
  revalidatePath(`/admin/productos/${productId}/editar`);
}
