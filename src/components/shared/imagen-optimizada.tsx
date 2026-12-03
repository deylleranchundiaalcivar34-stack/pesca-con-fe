"use client";

import { useState } from "react";
import NextImage, { type ImageProps } from "next/image";
import { canOptimizeCloudinaryImage, cloudinaryImageLoader } from "@/lib/optimizacion-imagenes";

const placeholder = "/images/products/product-placeholder.png";

// Conserva Next para archivos locales y sirve las fotos remotas desde su propio CDN.
export default function OptimizedImage({ src, onLoad, onError, loader, unoptimized, ...props }: ImageProps) {
  const [failure, setFailure] = useState<{ source: ImageProps["src"]; attempt: number } | null>(null);
  const attempt = failure?.source === src ? failure.attempt : 0;
  const isPlaceholder = attempt >= 2;
  const cloudinary = typeof src === "string" && canOptimizeCloudinaryImage(src);

  return (
    <NextImage
      {...props}
      key={attempt}
      src={isPlaceholder ? placeholder : src}
      loader={attempt > 0 ? undefined : loader ?? (cloudinary ? cloudinaryImageLoader : undefined)}
      unoptimized={unoptimized || attempt > 0}
      onLoad={(event) => {
        if (!isPlaceholder) onLoad?.(event);
      }}
      onError={(event) => {
        if (attempt >= 2) return;
        // Una segunda vía usa el original; un fallo definitivo conserva un respaldo local.
        setFailure({ source: src, attempt: attempt + 1 });
        if (attempt === 1) onError?.(event);
      }}
    />
  );
}
