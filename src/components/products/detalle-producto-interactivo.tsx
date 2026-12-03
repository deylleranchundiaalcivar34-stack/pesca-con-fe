"use client";

import { useRef, useState } from "react";
import type { CatalogAttribute, Product } from "@/types/producto";
import { ProductDetailActions } from "@/components/products/acciones-detalle-producto";
import { ProductGallery } from "@/components/products/galeria-producto";
import { hasColorVariants, hasLureColorSelector } from "@/lib/opciones-producto";
import { getVariantImage } from "@/lib/imagenes-producto";

interface InteractiveProductDetailProps {
  product: Product;
  variantAttributes: CatalogAttribute[];
}

// Sincroniza la galería y las muestras de color sin convertir la página entera en cliente.
export function InteractiveProductDetail({ product, variantAttributes }: InteractiveProductDetailProps) {
  const galleryRef = useRef<HTMLDivElement>(null);
  const isColorVariantProduct = hasColorVariants(product);
  const initialColorVariant = isColorVariantProduct
    ? product.variants.find((variant) => variant.stock > 0) ?? product.variants[0]
    : undefined;
  const [selectedVariantId, setSelectedVariantId] = useState(initialColorVariant?.id ?? "");
  const [selectedImageId, setSelectedImageId] = useState(
    getVariantImage(product.images, initialColorVariant)?.id ??
      product.images[0]?.id,
  );

  const selectImage = (imageId: string) => {
    setSelectedImageId(imageId);
    if (!isColorVariantProduct) return;

    const image = product.images.find((item) => item.id === imageId);
    const variantId = image?.variantId ?? (image && product.variants.find((variant) => variant.image === image.url)?.id);
    if (variantId) setSelectedVariantId(variantId);
  };

  const revealGallery = () => {
    if (!window.matchMedia("(max-width: 1023px)").matches) return;

    galleryRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  };

  const selectColorImage = (imageId: string) => {
    selectImage(imageId);
    revealGallery();
  };

  const selectVariant = (variantId: string) => {
    setSelectedVariantId(variantId);
    const firstVariantImage = getVariantImage(product.images, product.variants.find((variant) => variant.id === variantId));
    if (firstVariantImage) {
      setSelectedImageId(firstVariantImage.id);
      revealGallery();
    }
  };

  return (
    <>
      <div ref={galleryRef} className="w-full min-w-0 scroll-mt-20">
        <ProductGallery
          product={product}
          selectedImageId={selectedImageId}
          onSelectedImageIdChange={selectImage}
          onThumbnailSelect={revealGallery}
          showThumbnails={!hasLureColorSelector(product)}
        />
      </div>

      <div className="w-full min-w-0 rounded-xl border border-border bg-white p-4 [overflow-wrap:anywhere] shadow-[0_18px_45px_rgb(13_110_253_/_0.1)] sm:p-5 lg:sticky lg:top-24">
        <h1 className="text-2xl font-black leading-tight tracking-tight text-dark-blue sm:text-[1.75rem] sm:leading-[1.1]">
          {product.name}
        </h1>
        <p className="mt-2 text-sm font-semibold text-primary">
          {product.catalogPath.map((item) => item.name).join(" / ")}
        </p>

        <div className="mt-5 min-w-0 border-t border-border pt-4">
          <ProductDetailActions
            product={product}
            variantAttributes={variantAttributes}
            selectedImageId={selectedImageId}
            onSelectedImageIdChange={selectColorImage}
            selectedVariantId={isColorVariantProduct ? selectedVariantId : undefined}
            onSelectedVariantIdChange={isColorVariantProduct ? selectVariant : undefined}
          />
        </div>
      </div>
    </>
  );
}
