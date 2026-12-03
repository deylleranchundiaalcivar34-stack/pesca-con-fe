"use client";

import Image from "@/components/shared/imagen-optimizada";
import { useState } from "react";

export function AccountAvatar({ src, initials }: { src?: string; initials: string }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-bold text-dark-blue">
      {src && failedUrl !== src ? (
        <Image src={src} alt="Foto de perfil" width={56} height={56} unoptimized
          className="size-full object-cover" referrerPolicy="no-referrer" onError={() => setFailedUrl(src)} />
      ) : initials}
    </div>
  );
}
