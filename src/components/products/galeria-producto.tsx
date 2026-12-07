"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
} from "react";
import Image from "@/components/shared/imagen-optimizada";
import { getImageProps } from "next/image";
import { ChevronLeft, ChevronRight, ImageOff, LoaderCircle, ZoomIn } from "lucide-react";
import { ProductImageLightbox } from "@/components/products/visor-imagen-producto";
import { preventProtectedImageAction } from "@/components/products/marca-agua-imagen-producto";
import type { Product, ProductImage } from "@/types/producto";
import { canAutoRotateProductGallery } from "@/lib/rotacion-galeria-producto";
import { getProductImageSelectionStyle } from "@/lib/imagenes-producto";
import { canOptimizeCloudinaryImage, cloudinaryImageLoader } from "@/lib/optimizacion-imagenes";

interface ProductGalleryProps {
  product: Product;
  selectedImageId?: string;
  onSelectedImageIdChange?: (imageId: string) => void;
  onThumbnailSelect?: () => void;
  showThumbnails?: boolean;
}

const fallbackImage = "/images/products/product-placeholder.png";
const autoAdvanceDelayMs = 4_000;

// Muestra imagen principal y miniaturas del producto.
export function ProductGallery({ product, selectedImageId, onSelectedImageIdChange, onThumbnailSelect, showThumbnails = true }: ProductGalleryProps) {
  const images = useMemo<ProductImage[]>(
    () =>
      product.images.length
        ? product.images
        : [
            {
              id: "placeholder",
              url: fallbackImage,
              alt: product.name,
              isMain: true,
            },
          ],
    [product.images, product.name],
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lightboxPreviews, setLightboxPreviews] = useState<ReadonlyMap<string, string> | null>(null);
  const isLightboxOpen = lightboxPreviews !== null;
  const previews = useRef(new Map<string, string>());
  const zoomButton = useRef<HTMLButtonElement>(null);
  const [isFocusedWithin, setIsFocusedWithin] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const thumbnailStripRef = useRef<HTMLDivElement>(null);
  const [thumbnailEdges, setThumbnailEdges] = useState({ before: false, after: false });
  const [loadedImageId, setLoadedImageId] = useState<string | null>(null);
  const [imageErrorId, setImageErrorId] = useState<string | null>(null);
  const [imageRetryVersion, setImageRetryVersion] = useState(0);
  const prefetchedImages = useRef(new Set<string>());
  const canAutoAdvance = canAutoRotateProductGallery(product);
  const controlledIndex = selectedImageId
    ? images.findIndex((image) => image.id === selectedImageId)
    : -1;
  const activeIndex = controlledIndex >= 0 ? controlledIndex : selectedIndex;
  const selected = images[activeIndex] ?? images[0];
  const hasThumbnails = showThumbnails && images.length > 1;
  const galleryImageSizes = hasThumbnails
    ? "(min-width: 1600px) 800px, (min-width: 1024px) calc(59.1vw - 150px), (min-width: 640px) calc(100vw - 140px), calc(100vw - 32px)"
    : "(min-width: 1600px) 890px, (min-width: 1024px) calc(59.1vw - 57px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)";

  useEffect(() => {
    // La foto visible tiene prioridad. Solo después se preparan las dos vecinas.
    if (isLightboxOpen || loadedImageId !== selected.id || images.length < 2) return;
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (connection?.saveData || ["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) return;
    const neighbors = connection?.effectiveType === "3g"
      ? [(activeIndex + 1) % images.length]
      : [(activeIndex + 1) % images.length, (activeIndex - 1 + images.length) % images.length];
    for (const index of neighbors) {
      const photo = images[index];
      if (photo.id === selected.id || prefetchedImages.current.has(photo.url)) continue;
      const { props } = getImageProps({
        src: photo.url,
        alt: photo.alt,
        fill: true,
        sizes: galleryImageSizes,
        loader: canOptimizeCloudinaryImage(photo.url) ? cloudinaryImageLoader : undefined,
      });
      const preload = new window.Image();
      preload.decoding = "async";
      preload.fetchPriority = "low";
      preload.sizes = props.sizes ?? galleryImageSizes;
      if (props.srcSet) preload.srcset = props.srcSet;
      prefetchedImages.current.add(photo.url);
      preload.onerror = () => prefetchedImages.current.delete(photo.url);
      preload.src = props.src;
    }
  }, [activeIndex, galleryImageSizes, images, isLightboxOpen, loadedImageId, selected.id]);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current === null) return;

    window.clearTimeout(autoAdvanceTimerRef.current);
    autoAdvanceTimerRef.current = null;
  }, []);

  const selectImage = useCallback(
    (index: number) => {
      setSelectedIndex(index);
      onSelectedImageIdChange?.(images[index]?.id ?? images[0].id);
    },
    [images, onSelectedImageIdChange],
  );

  const selectNextImage = useCallback(() => {
    selectImage((activeIndex + 1) % images.length);
  }, [activeIndex, images.length, selectImage]);

  const scheduleAutoAdvance = useCallback(() => {
    clearAutoAdvance();

    if (
      !canAutoAdvance ||
      isLightboxOpen ||
      isFocusedWithin ||
      !isPageVisible ||
      prefersReducedMotion
    ) {
      return;
    }

    autoAdvanceTimerRef.current = window.setTimeout(
      selectNextImage,
      autoAdvanceDelayMs,
    );
  }, [
    canAutoAdvance,
    clearAutoAdvance,
    isFocusedWithin,
    isLightboxOpen,
    isPageVisible,
    prefersReducedMotion,
    selectNextImage,
  ]);

  const selectPreviousImage = () => {
    selectImage((activeIndex - 1 + images.length) % images.length);
  };

  useEffect(() => {
    const strip = thumbnailStripRef.current;
    if (!strip) return;

    const updateEdges = () => {
      const before = strip.scrollLeft > 2 || strip.scrollTop > 2;
      const after = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2 ||
        strip.scrollTop + strip.clientHeight < strip.scrollHeight - 2;
      setThumbnailEdges((current) =>
        current.before === before && current.after === after ? current : { before, after },
      );
    };

    updateEdges();
    strip.addEventListener("scroll", updateEdges, { passive: true });
    const observer = new ResizeObserver(updateEdges);
    observer.observe(strip);
    return () => {
      strip.removeEventListener("scroll", updateEdges);
      observer.disconnect();
    };
  }, [images.length, showThumbnails]);

  useEffect(() => {
    const strip = thumbnailStripRef.current;
    const thumbnail = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!strip || !thumbnail) return;

    const bounds = strip.getBoundingClientRect();
    const selectedBounds = thumbnail.getBoundingClientRect();
    const left = selectedBounds.left < bounds.left ? selectedBounds.left - bounds.left
      : selectedBounds.right > bounds.right ? selectedBounds.right - bounds.right : 0;
    const top = selectedBounds.top < bounds.top ? selectedBounds.top - bounds.top
      : selectedBounds.bottom > bounds.bottom ? selectedBounds.bottom - bounds.bottom : 0;

    if (left || top) {
      strip.scrollBy({ left, top, behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  }, [selected.id, prefersReducedMotion]);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => {
      setPrefersReducedMotion(motionPreference.matches);
    };

    updateMotionPreference();
    motionPreference.addEventListener("change", updateMotionPreference);

    return () => {
      motionPreference.removeEventListener("change", updateMotionPreference);
    };
  }, []);

  useEffect(() => {
    const updatePageVisibility = () => {
      setIsPageVisible(document.visibilityState === "visible");
    };

    updatePageVisibility();
    document.addEventListener("visibilitychange", updatePageVisibility);

    return () => {
      document.removeEventListener("visibilitychange", updatePageVisibility);
    };
  }, []);

  useEffect(() => {
    scheduleAutoAdvance();
    return clearAutoAdvance;
  }, [clearAutoAdvance, scheduleAutoAdvance]);

  const handleBlurWithin = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsFocusedWithin(false);
    }
  };

  return (
    <div
      data-auto-advance={canAutoAdvance ? "enabled" : "disabled"}
      onPointerMove={isLightboxOpen ? undefined : scheduleAutoAdvance}
      onPointerDown={isLightboxOpen ? undefined : scheduleAutoAdvance}
      onContextMenu={preventProtectedImageAction}
      onDragStart={preventProtectedImageAction}
      onFocusCapture={() => setIsFocusedWithin(true)}
      onBlurCapture={handleBlurWithin}
      className="w-full min-w-0 max-w-full select-none [-webkit-touch-callout:none] lg:h-[640px] xl:h-[680px]"
    >
      <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row lg:h-full">
        {showThumbnails && images.length > 1 ? (
          <div className="relative order-2 w-full min-w-0 max-w-full shrink-0 sm:order-1 sm:flex sm:w-20 sm:flex-col sm:justify-center lg:h-full">
            <div
              ref={thumbnailStripRef}
              role="group"
              aria-label="Imágenes del producto"
              className="flex min-w-0 max-w-full gap-2 overflow-x-auto overscroll-contain p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:max-h-[520px] sm:flex-col sm:gap-3 sm:overflow-x-hidden sm:overflow-y-auto sm:pr-2 lg:h-full lg:max-h-full"
            >
              {images.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => {
                    selectImage(index);
                    onThumbnailSelect?.();
                  }}
                  className="relative aspect-square w-14 shrink-0 overflow-hidden rounded-md border-2 border-border bg-white shadow-sm transition first:ml-auto last:mr-auto hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-16 sm:self-center sm:first:ml-0 sm:first:mt-auto sm:last:mr-0 sm:last:mb-auto"
                  style={getProductImageSelectionStyle(selected.id === image.id)}
                  aria-label={`Ver imagen: ${image.alt}`}
                  aria-pressed={selected.id === image.id}
                >
                  <Image
                    src={image.url}
                    alt={image.alt}
                    fill
                    draggable={false}
                    sizes="(min-width: 640px) 64px, 56px"
                    onLoad={({ currentTarget }) => {
                      if (!previews.current.has(image.id)) previews.current.set(image.id, currentTarget.currentSrc);
                    }}
                    className="object-contain p-2"
                  />
                </button>
              ))}
            </div>
            {thumbnailEdges.before ? (
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-5 bg-linear-to-r from-secondary to-transparent sm:inset-x-0 sm:inset-y-auto sm:top-0 sm:h-5 sm:w-auto sm:bg-linear-to-b" />
            ) : null}
            {thumbnailEdges.after ? (
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 w-5 bg-linear-to-l from-secondary to-transparent sm:inset-x-0 sm:inset-y-auto sm:bottom-0 sm:h-5 sm:w-auto sm:bg-linear-to-t" />
            ) : null}
          </div>
        ) : null}

        <div
          className="relative aspect-[4/3] w-full min-w-0 flex-none overflow-hidden rounded-lg border border-border bg-white shadow-[0_18px_45px_rgb(5_44_101_/_0.12)] transition-colors duration-300 hover:border-primary/40 sm:order-2 sm:aspect-[5/4] sm:w-auto sm:flex-1 lg:aspect-auto lg:h-full"
        >
          <Image
            key={`${selected.id}-${imageRetryVersion}`}
            src={selected.url}
            alt={selected.alt}
            fill
            draggable={false}
            loading="eager"
            fetchPriority={isLightboxOpen ? "low" : "high"}
            decoding="async"
            sizes={galleryImageSizes}
            onLoad={(event) => {
              setLoadedImageId(selected.id);
              setImageErrorId(null);
              const image = event.currentTarget;
              previews.current.set(selected.id, image.currentSrc);
              if (!prefersReducedMotion && typeof image.animate === "function") {
                image.animate(
                  [{ opacity: 0.85, transform: "translateX(12px)" }, { opacity: 1, transform: "translateX(0)" }],
                  { duration: 220, easing: "ease-out" },
                );
              }
            }}
            onError={() => setImageErrorId(selected.id)}
            className="object-contain p-3 sm:p-5"
          />
          {imageErrorId === selected.id ? (
            <div role="alert" className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-white/95 p-8 text-center">
              <ImageOff className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-dark-blue">No se pudo cargar esta foto.</p>
              <button type="button" className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-secondary" onClick={() => {
                setImageErrorId(null);
                setLoadedImageId(null);
                setImageRetryVersion((version) => version + 1);
              }}>Volver a cargar la foto</button>
            </div>
          ) : loadedImageId !== selected.id ? (
            <span role="status" className="pointer-events-none absolute bottom-3 left-3 z-20 inline-flex items-center gap-2 rounded-full border border-border bg-white/95 px-3 py-1.5 text-xs text-muted-foreground shadow-sm">
              <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              Cargando foto…
            </span>
          ) : null}
          {imageErrorId !== selected.id ? (
            <button
              ref={zoomButton}
              type="button"
              onClick={() => setLightboxPreviews(new Map(previews.current))}
              className="absolute right-3 top-3 z-10 grid size-10 cursor-zoom-in place-items-center rounded-full border border-border bg-white/95 text-dark-blue shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary md:pointer-fine:inset-0 md:pointer-fine:size-full md:pointer-fine:rounded-none md:pointer-fine:border-0 md:pointer-fine:bg-transparent md:pointer-fine:shadow-none"
              aria-label={`Ampliar imagen: ${selected.alt}`}
              aria-haspopup="dialog"
            >
              <ZoomIn className="size-5 md:pointer-fine:hidden" aria-hidden="true" />
            </button>
          ) : null}

          {images.length > 1 ? (
            <>
              <button
                type="button"
                onClick={selectPreviousImage}
                className="absolute left-3 top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-primary/20 bg-white/90 text-dark-blue shadow-md transition hover:scale-105 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:left-4"
                aria-label="Ver imagen anterior"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={selectNextImage}
                className="absolute right-3 top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-primary/20 bg-white/90 text-dark-blue shadow-md transition hover:scale-105 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:right-4"
                aria-label="Ver imagen siguiente"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {lightboxPreviews ? (
        <ProductImageLightbox
          images={images}
          previewSources={lightboxPreviews}
          selectedIndex={activeIndex}
          onSelectedIndexChange={selectImage}
          onClose={() => setLightboxPreviews(null)}
          onRestoreFocus={() => zoomButton.current?.focus({ preventScroll: true })}
        />
      ) : null}
    </div>
  );
}
