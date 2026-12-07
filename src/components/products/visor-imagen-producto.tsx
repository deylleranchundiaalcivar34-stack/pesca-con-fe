"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import Image from "@/components/shared/imagen-optimizada";
import { preventProtectedImageAction } from "@/components/products/marca-agua-imagen-producto";
import { getProductImageSelectionStyle } from "@/lib/imagenes-producto";
import type { ProductImage } from "@/types/producto";

interface ProductImageLightboxProps {
  images: ProductImage[];
  previewSources: ReadonlyMap<string, string>;
  selectedIndex: number;
  onSelectedIndexChange: (index: number) => void;
  onClose: () => void;
  onRestoreFocus: () => void;
}

const lensSize = 190;
const lensScale = 1.65;
const thumbnailSizes = "(min-width: 640px) 64px, 56px";
const arrowClass = "absolute top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-primary/20 bg-white/90 text-dark-blue shadow-md transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export function ProductImageLightbox({
  images,
  previewSources,
  selectedIndex,
  onSelectedIndexChange,
  onClose,
  onRestoreFocus,
}: ProductImageLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [viewerPreviews, setViewerPreviews] = useState(previewSources);
  const selected = images[selectedIndex] ?? images[0];
  const hasMultipleImages = images.length > 1;
  const step = (direction: number) =>
    onSelectedIndexChange((selectedIndex + direction + images.length) % images.length);

  useLayoutEffect(() => {
    // El diálogo nativo aísla el fondo sin cambiar los atributos de componentes aún en carga.
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function closeViewer() {
    dialogRef.current?.close();
    onClose();
    onRestoreFocus();
  }

  return (
    <dialog
      ref={dialogRef}
      data-product-image-viewer
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 m-auto h-[calc(100dvh-2rem)] max-h-none w-[calc(100%-2rem)] max-w-6xl select-none flex-col overflow-hidden rounded-2xl bg-white p-3 shadow-2xl outline-none [color:inherit] [-webkit-touch-callout:none] backdrop:bg-dark-blue/85 open:flex sm:h-[calc(100dvh-4rem)] sm:w-[calc(100%-4rem)] sm:p-5"
      onCancel={(event) => {
        event.preventDefault();
        closeViewer();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) closeViewer();
      }}
      onContextMenu={preventProtectedImageAction}
      onDragStart={preventProtectedImageAction}
      onKeyDown={(event) => {
        if (!hasMultipleImages || event.defaultPrevented) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      <h2 id={titleId} className="sr-only">Visor ampliado de imagen del producto</h2>
      <p id={descriptionId} className="sr-only">{selected.alt}</p>
      <button type="button" onClick={closeViewer} className="absolute right-5 top-5 z-30 grid size-11 place-items-center rounded-full border border-border bg-white text-dark-blue shadow-md transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Cerrar visor de imagen">
        <X className="size-5" aria-hidden="true" />
      </button>

      <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row sm:gap-5">
        {hasMultipleImages ? (
          <div className="order-2 flex min-h-0 min-w-0 max-w-full shrink-0 gap-2 overflow-x-auto p-1 sm:order-1 sm:w-24 sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto sm:pr-2">
            {images.map((image, index) => (
              <button
                key={image.id}
                type="button"
                onClick={() => onSelectedIndexChange(index)}
                className="relative aspect-square w-14 shrink-0 overflow-hidden rounded-md border-2 border-border bg-white transition first:ml-auto last:mr-auto hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-16 sm:self-center sm:first:ml-0 sm:first:mt-auto sm:last:mr-0 sm:last:mb-auto"
                style={getProductImageSelectionStyle(selected.id === image.id)}
                aria-label={`Ver imagen: ${image.alt}`}
                aria-pressed={selected.id === image.id}
              >
                <Image
                  src={image.url}
                  alt=""
                  fill
                  draggable={false}
                  sizes={thumbnailSizes}
                  onLoad={({ currentTarget }) => {
                    const src = currentTarget.currentSrc;
                    setViewerPreviews((previews) => previews.has(image.id) ? previews : new Map(previews).set(image.id, src));
                  }}
                  className="object-contain p-1"
                />
              </button>
            ))}
          </div>
        ) : null}

        <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-secondary/40">
          <ZoomablePhoto key={selected.id} image={selected} preview={viewerPreviews.get(selected.id)} hasThumbnails={hasMultipleImages} />
          {hasMultipleImages ? (
            <>
              <button type="button" onClick={() => step(-1)} className={`${arrowClass} left-3 sm:left-5`} aria-label="Ver imagen anterior">
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => step(1)} className={`${arrowClass} right-3 sm:right-5`} aria-label="Ver imagen siguiente">
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}

function ZoomablePhoto({ image, preview, hasThumbnails }: { image: ProductImage; preview?: string; hasThumbnails: boolean }) {
  const [loadedSource, setLoadedSource] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [requestedDetail, setRequestedDetail] = useState(false);
  const [sourceBeforeZoom, setSourceBeforeZoom] = useState<string>();
  const viewportRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLImageElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const pointerFrame = useRef<number | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const fallback = loadedSource ?? preview;
  const showDetail = Boolean(loadedSource) && loadedSource !== sourceBeforeZoom && !failed;
  const fittedSizes = hasThumbnails
    ? "(min-width: 1280px) 1000px, (min-width: 640px) calc(100vw - 220px), calc(100vw - 56px)"
    : "(min-width: 1280px) 1110px, (min-width: 640px) calc(100vw - 104px), calc(100vw - 56px)";
  const detailSizes = "(min-width: 1280px) 1850px, (min-width: 640px) calc(170vw - 176px), 170vw";

  useEffect(() => () => {
    if (pointerFrame.current !== null) window.cancelAnimationFrame(pointerFrame.current);
  }, []);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!zoomed || !viewport) return;
    viewport.scrollTo(
      (viewport.scrollWidth - viewport.clientWidth) / 2,
      (viewport.scrollHeight - viewport.clientHeight) / 2,
    );
  }, [zoomed]);

  function hideLens() {
    if (pointerFrame.current !== null) window.cancelAnimationFrame(pointerFrame.current);
    pointerFrame.current = null;
    if (lensRef.current) lensRef.current.style.visibility = "hidden";
  }

  function moveLens(event: PointerEvent<HTMLDivElement>) {
    if (zoomed || event.pointerType !== "mouse") return;
    pointer.current = { x: event.clientX, y: event.clientY };
    if (pointerFrame.current !== null) return;
    pointerFrame.current = window.requestAnimationFrame(() => {
      pointerFrame.current = null;
      const viewport = viewportRef.current;
      const lens = lensRef.current;
      const photo = showDetail || !fallback ? photoRef.current : previewRef.current;
      if (!viewport || !lens) return;
      if (!photo?.complete || !photo.naturalWidth) {
        lens.style.visibility = "hidden";
        return;
      }

      const bounds = viewport.getBoundingClientRect();
      const fit = Math.min(bounds.width / photo.naturalWidth, bounds.height / photo.naturalHeight);
      const width = photo.naturalWidth * fit;
      const height = photo.naturalHeight * fit;
      const left = (bounds.width - width) / 2;
      const top = (bounds.height - height) / 2;
      const x = pointer.current.x - bounds.left - left;
      const y = pointer.current.y - bounds.top - top;
      if (x < 0 || x > width || y < 0 || y > height) {
        lens.style.visibility = "hidden";
        return;
      }

      const size = Math.min(lensSize, width, height);
      const lensLeft = left + Math.min(Math.max(x - size / 2, 0), width - size);
      const lensTop = top + Math.min(Math.max(y - size / 2, 0), height - size);
      // La lupa usa exactamente el recurso que el navegador ya descargó para la foto.
      lens.style.backgroundImage = `url(${JSON.stringify(photo.currentSrc)})`;
      lens.style.backgroundSize = `${width * lensScale}px ${height * lensScale}px`;
      const offsetX = Math.max(size - width * lensScale, Math.min(0, size / 2 - x * lensScale));
      const offsetY = Math.max(size - height * lensScale, Math.min(0, size / 2 - y * lensScale));
      lens.style.backgroundPosition = `${offsetX}px ${offsetY}px`;
      lens.style.width = `${size}px`;
      lens.style.height = `${size}px`;
      lens.style.transform = `translate3d(${lensLeft}px, ${lensTop}px, 0)`;
      lens.style.visibility = "visible";
    });
  }

  return (
    <>
      <div
        ref={viewportRef}
        className={`relative size-full ${zoomed ? "overflow-auto overscroll-contain [scrollbar-width:none]" : "overflow-hidden [@media(pointer:fine)]:cursor-zoom-in"}`}
        tabIndex={zoomed ? 0 : undefined}
        aria-label={zoomed ? "Desplazar foto ampliada" : undefined}
        onKeyDown={(event) => { if (zoomed && event.key.startsWith("Arrow")) event.stopPropagation(); }}
        onPointerMove={moveLens}
        onPointerLeave={hideLens}
      >
        <div className={`relative ${zoomed ? "h-[180%] w-[180%]" : "size-full"}`}>
          {fallback ? (
            // eslint-disable-next-line @next/next/no-img-element -- Reutiliza la URL exacta que ya cargó la galería.
            <img ref={previewRef} src={fallback} alt="" draggable={false} className={`absolute inset-0 size-full object-contain ${showDetail ? "opacity-0" : ""}`} />
          ) : null}
          <Image
            src={image.url}
            alt={image.alt}
            fill
            draggable={false}
            loading="eager"
            fetchPriority="high"
            sizes={requestedDetail ? detailSizes : fittedSizes}
            onLoad={({ currentTarget }) => {
              photoRef.current = currentTarget;
              setLoadedSource(currentTarget.currentSrc);
              setFailed(false);
            }}
            onError={() => setFailed(true)}
            className={`object-contain ${fallback && !showDetail ? "opacity-0" : ""}`}
          />
        </div>
        <div
          ref={lensRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute left-0 top-0 z-10 rounded-lg border-2 border-white bg-white bg-no-repeat shadow-lg ring-1 ring-primary/35"
        />
      </div>
      {!fallback && !showDetail ? (
        <span role="status" className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1.5 text-xs text-muted-foreground shadow-sm">
          {failed ? "No se pudo cargar la foto." : "Cargando foto…"}
        </span>
      ) : null}
      <button
        type="button"
        className="absolute bottom-3 right-3 z-20 grid size-11 place-items-center rounded-full border border-border bg-white text-dark-blue shadow-md transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={zoomed ? "Restablecer zoom" : "Ampliar foto"}
        onClick={() => {
          hideLens();
          if (!requestedDetail) {
            setSourceBeforeZoom(loadedSource);
            setRequestedDetail(true);
          }
          setZoomed((current) => !current);
        }}
      >
        {zoomed ? <ZoomOut className="size-5" aria-hidden="true" /> : <ZoomIn className="size-5" aria-hidden="true" />}
      </button>
    </>
  );
}
