"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { deleteCloudinaryImage, uploadProductImage } from "@/lib/cloudinary";
import { getActivePromotionBlockMessage, PROMOTION_SETUP_MESSAGE, readPromotionDraft } from "@/lib/promociones";
import { reportServerError } from "@/lib/safe-server-error";
import { MAX_PRODUCT_IMAGE_DIMENSION, validateProductImageFiles } from "@/lib/seguridad-imagenes";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { getAdminPromotionCreationStatus, isPromotionSchemaMissing, PROMOTION_CACHE_TAG } from "@/lib/supabase/promociones";

const promotionsPath = "/admin/productos/promociones";

function invalidatePromotions() {
  updateTag(PROMOTION_CACHE_TAG);
  revalidatePath(promotionsPath);
  revalidatePath(`${promotionsPath}/nueva`);
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/checkout");
}

function saveError(error: { code?: string; message: string }) {
  if (error.code === "23P01") return "Ya hay una promoción habilitada que coincide con esas fechas. Ajusta las fechas o desactiva la otra promoción.";
  if (isPromotionSchemaMissing(error)) return PROMOTION_SETUP_MESSAGE;
  reportServerError("No se pudo guardar la promoción", error);
  return "No pudimos guardar la promoción. Inténtalo nuevamente.";
}

export async function createPromotion(form: FormData): Promise<{ code: string } | { error: string }> {
  const { supabase } = await requireAdmin("catalog.write");
  const draft = readPromotionDraft(form);
  if ("error" in draft) return draft;

  let creationStatus: Awaited<ReturnType<typeof getAdminPromotionCreationStatus>>;
  try {
    creationStatus = await getAdminPromotionCreationStatus(supabase);
  } catch (error) {
    reportServerError("No se pudo consultar la promoción activa", error);
    return { error: "No pudimos comprobar si hay una promoción activa. Inténtalo nuevamente." };
  }
  if (!creationStatus.available) return { error: PROMOTION_SETUP_MESSAGE };
  if (creationStatus.active) return { error: getActivePromotionBlockMessage(creationStatus.active, creationStatus.available) };

  const conflict = await supabase.from("eventos_descuento").select("nombre").eq("habilitada", true)
    .lt("desde", draft.endsAt).gt("hasta", draft.startsAt).order("desde").limit(1).maybeSingle<{ nombre: string }>();
  if (conflict.error) return { error: saveError(conflict.error) };
  if (conflict.data) {
    return { error: `Las fechas coinciden con «${conflict.data.nombre}». Elige un período que no se cruce con esa promoción.` };
  }

  const file = form.get("imagen");
  const image = file instanceof File && file.size ? file : null;
  let uploaded: Awaited<ReturnType<typeof uploadProductImage>> | undefined;

  if (image) {
    try {
      await validateProductImageFiles([image]);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Revisa el formato y tamaño de la imagen." };
    }
    try {
      uploaded = await uploadProductImage(image, "pesca-con-fe/promociones");
      if (Math.max(uploaded.width, uploaded.height) > MAX_PRODUCT_IMAGE_DIMENSION) {
        await Promise.allSettled([deleteCloudinaryImage(uploaded.public_id)]);
        return { error: "La imagen supera el tamaño permitido en píxeles." };
      }
    } catch (error) {
      reportServerError("No se pudo subir la imagen de la promoción", error);
      return { error: "No pudimos subir la imagen de la promoción." };
    }
  }

  const code = `EVENTO-${randomUUID().replaceAll("-", "").toUpperCase()}`;
  const { error } = await supabase.from("eventos_descuento").insert({
    codigo: code, nombre: draft.name, porcentaje: draft.percentage,
    compra_minima: draft.minimumSubtotal, tope_descuento: draft.maximumDiscount,
    primera_compra: draft.firstPurchaseOnly, desde: draft.startsAt, hasta: draft.endsAt,
    imagen_url: uploaded?.secure_url ?? null,
  });
  if (error) {
    if (uploaded && error.code) await Promise.allSettled([deleteCloudinaryImage(uploaded.public_id)]);
    return { error: saveError(error) };
  }

  invalidatePromotions();
  return { code };
}

export async function setPromotionEnabled(_previous: string, form: FormData): Promise<string> {
  const { supabase } = await requireAdmin("catalog.write");
  const code = form.get("codigo");
  const enabled = form.get("habilitada");
  if (typeof code !== "string" || !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(code) || (enabled !== "si" && enabled !== "no")) {
    return "Revisa la promoción seleccionada.";
  }

  const { data, error } = await supabase.from("eventos_descuento").update({ habilitada: enabled === "si" })
    .eq("codigo", code).select("codigo").maybeSingle();
  if (error) return saveError(error);
  if (!data) return "No encontramos la promoción.";
  invalidatePromotions();
  return "";
}
