"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { setPromotionEnabled } from "@/app/admin/productos/promociones/acciones";

export function PromotionStatusButton({ code, enabled }: { code: string; enabled: boolean }) {
  const [error, action, pending] = useActionState(setPromotionEnabled, "");
  return (
    <form action={action} className="space-y-1">
      <input name="codigo" type="hidden" value={code} />
      <input name="habilitada" type="hidden" value={enabled ? "no" : "si"} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Guardando…" : enabled ? "Desactivar" : "Habilitar"}
      </Button>
      {error ? <p className="max-w-64 text-xs text-destructive" role="alert">{error}</p> : null}
    </form>
  );
}
