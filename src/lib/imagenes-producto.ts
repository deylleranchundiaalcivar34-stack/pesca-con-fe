import type { ProductImage, ProductVariant } from "@/types/producto";

export function getVariantImage(images: ProductImage[], variant: Pick<ProductVariant, "id" | "image"> | undefined) {
  if (!variant) return undefined;
  return images.find((image) => image.variantId === variant.id) ??
    (variant.image ? images.find((image) => image.url === variant.image) : undefined);
}

export function getProductImageSelectionStyle(selected: boolean) {
  return { borderColor: selected ? "#0d6efd" : undefined, backgroundColor: "#ffffff" };
}

// El administrador necesita ver y contar también las fotos de colores inactivos.
export function getProductImagesForView(
  images: ProductImage[],
  variants: Pick<ProductVariant, "id" | "isActive">[],
  view: "public" | "admin" = "public",
) {
  if (view === "admin") return images;
  const activeIds = new Set(variants.filter((variant) => variant.isActive).map((variant) => variant.id));
  return images.filter((image) => !image.variantId || activeIds.has(image.variantId));
}

type ColorImage = { variantId?: string; color?: string };

function normalizeColor(value: string | undefined) {
  return value?.normalize("NFKC").trim().toLocaleLowerCase("es").replace(/\s+/g, " ") ?? "";
}

function matchesColor(first: ColorImage, second: ColorImage) {
  return Boolean(
    (first.variantId && first.variantId === second.variantId) ||
    (normalizeColor(first.color) && normalizeColor(first.color) === normalizeColor(second.color)),
  );
}

// Para señuelos por color, una nueva foto exige un color y no puede duplicarlo.
export function validateColorImageSelection(saved: ColorImage[], incoming: ColorImage[]) {
  const selected: ColorImage[] = [];
  for (const [index, image] of incoming.entries()) {
    if (!image.variantId) throw new Error(`Selecciona el color de la foto ${index + 1} antes de guardar.`);
    const label = image.color?.trim() || `de la foto ${index + 1}`;
    if (selected.some((other) => matchesColor(image, other))) {
      throw new Error(`Seleccionaste más de una foto para el color «${label}». Deja una sola foto para ese color.`);
    }
    if (saved.some((other) => matchesColor(image, other))) {
      throw new Error(`El color «${label}» ya tiene una foto guardada. Puedes usar esa foto o quitarla antes de subir su reemplazo.`);
    }
    selected.push(image);
  }
}
