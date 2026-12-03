import { describe, expect, it } from "vitest";
import { getProductImagesForView, getVariantImage, validateColorImageSelection } from "./imagenes-producto";

describe("foto asociada al color", () => {
  const photos = [
    { id: "foto-asociada", url: "/asociada.jpg", alt: "Foto asociada", variantId: "rosa" },
    { id: "foto-anterior", url: "/anterior.jpg", alt: "Foto anterior" },
  ];

  it("prioriza la relación explícita del color aunque conserve una URL anterior", () => {
    expect(getVariantImage(photos, { id: "rosa", image: "/anterior.jpg" })?.id).toBe("foto-asociada");
  });

  it("admite una foto guardada por URL cuando no tiene relación de variante", () => {
    expect(getVariantImage(photos, { id: "azul", image: "/anterior.jpg" })?.id).toBe("foto-anterior");
  });

  it("no asigna al azar una foto cuando el color no tiene imagen", () => {
    expect(getVariantImage(photos, { id: "azul" })).toBeUndefined();
    expect(getVariantImage(photos, undefined)).toBeUndefined();
  });
});

describe("fotos visibles y conteo del editor", () => {
  const photos = [
    { id: "foto-azul", url: "/azul.jpg", alt: "Azul", variantId: "azul" },
    { id: "foto-rosa", url: "/rosa.jpg", alt: "Rosa", variantId: "rosa" },
  ];
  const variants = [{ id: "azul", isActive: true }, { id: "rosa", isActive: false }];

  it("muestra y cuenta al administrador la foto del color inactivo", () => {
    expect(getProductImagesForView(photos, variants, "admin")).toHaveLength(2);
  });

  it("mantiene oculta en la tienda la foto del color inactivo", () => {
    expect(getProductImagesForView(photos, variants)).toEqual([photos[0]]);
  });

  it("un producto sin fotos guardadas tiene cero fotos", () => {
    expect(getProductImagesForView([], variants, "admin")).toEqual([]);
  });
});

describe("una foto por color de señuelo", () => {
  it("exige seleccionar el color antes de subir la foto", () => {
    expect(() => validateColorImageSelection([], [{ color: "Azul" }])).toThrow("Selecciona el color");
  });

  it("acepta una foto por cada color diferente", () => {
    expect(() => validateColorImageSelection(
      [{ variantId: "azul", color: "Azul" }],
      [{ variantId: "rosa", color: "Rosa" }, { variantId: "rojo", color: "Rojo" }],
    )).not.toThrow();
  });

  it("impide volver a subir la foto de un color que ya tiene una", () => {
    expect(() => validateColorImageSelection(
      [{ variantId: "rosa", color: "Juliana Pink" }], [{ variantId: "rosa", color: "Juliana Pink" }],
    )).toThrow("Juliana Pink» ya tiene una foto guardada");
  });

  it("reconoce la misma etiqueta aunque se haya recreado el color con otro ID", () => {
    expect(() => validateColorImageSelection(
      [{ variantId: "viejo", color: "Juliana Pink" }], [{ variantId: "nuevo", color: " JULIANA  PINK " }],
    )).toThrow("ya tiene una foto guardada");
  });

  it("detecta dos archivos para el mismo color en un lote nuevo", () => {
    expect(() => validateColorImageSelection([], [
      { variantId: "rosa", color: "Rosa" }, { variantId: "rosa", color: "Rosa" },
    ])).toThrow("más de una foto");
  });
});
