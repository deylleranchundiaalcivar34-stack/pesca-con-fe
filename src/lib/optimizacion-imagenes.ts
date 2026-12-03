import type { ImageLoaderProps } from "next/image";

function cloudinaryUpload(src: string) {
  try {
    const url = new URL(src);
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" || url.username || url.password) return null;
    const match = url.pathname.match(/^(\/[^/]+\/image\/upload\/)(.*)$/);
    if (!match || match[2].startsWith("s--") || url.searchParams.has("__cld_token__")) return null;
    return { url, prefix: match[1], asset: match[2] };
  } catch {
    return null;
  }
}

export function canOptimizeCloudinaryImage(src: string) {
  return cloudinaryUpload(src) !== null;
}

// Cloudinary entrega la medida solicitada sin descargar el original en el servidor de Next.
export function cloudinaryImageLoader({ src, width, quality }: ImageLoaderProps) {
  const upload = cloudinaryUpload(src);
  if (!upload) return src;

  const size = Math.max(16, Math.min(3840, Math.round(width)));
  const compression = quality === undefined ? "q_auto" : `q_${Math.max(1, Math.min(100, Math.round(quality)))}`;
  const transform = `c_limit,w_${size}/${compression}/f_auto/`;
  const version = upload.asset.match(/(?:^|\/)v\d+\//);
  const position = version ? (version.index ?? 0) + (version[0].startsWith("/") ? 1 : 0) : 0;
  upload.url.pathname = upload.prefix + upload.asset.slice(0, position) + transform + upload.asset.slice(position);
  return upload.url.toString();
}
