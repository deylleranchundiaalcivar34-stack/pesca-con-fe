"use client";

import { ImagePlus, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { createPromotion } from "@/app/admin/productos/promociones/acciones";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/selector-fecha";

export function PromotionForm({ today }: { today: string }) {
  const router = useRouter();
  const [startsAt, setStartsAt] = useState(today);
  const [endsAt, setEndsAt] = useState(today);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await createPromotion(form);
        if ("error" in result) setError(result.error);
        else router.push("/admin/productos/promociones");
      } catch {
        setError("No pudimos confirmar el guardado. Revisa Promociones antes de reintentar.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error ? <p role="alert" className="rounded-lg border border-destructive/30 bg-white p-3 text-sm text-destructive">{error}</p> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader><CardTitle>Información y vigencia</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium text-dark-blue sm:col-span-2">
              Nombre de la promoción
              <Input name="nombre" required maxLength={100} disabled={pending} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-dark-blue">
              Porcentaje de descuento
              <Input name="porcentaje" type="number" min="0.01" max="99.99" step="0.01" inputMode="decimal" required disabled={pending} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-dark-blue">
              Compra mínima ($)
              <Input name="minimo" type="number" min="0" max="999999" step="0.01" defaultValue="0" required disabled={pending} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-dark-blue">
              Tope del descuento ($, opcional)
              <Input name="tope" type="number" min="0.01" max="999999" step="0.01" disabled={pending} />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-dark-blue">
              <input name="primera_compra" type="checkbox" value="si" disabled={pending} className="size-4 accent-primary" /> Solo primera compra
            </label>
            <input type="hidden" name="desde" value={startsAt} />
            <input type="hidden" name="hasta" value={endsAt} />
            <DatePicker label="Fecha de inicio" value={startsAt} today={today} onChange={setStartsAt} disabled={pending} />
            <DatePicker label="Último día" value={endsAt} today={today} onChange={setEndsAt} disabled={pending} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Imagen de la promoción</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Label htmlFor="event-image" className="flex items-center gap-2"><ImagePlus className="size-4" aria-hidden="true" /> Subir imagen (opcional)</Label>
            <Input id="event-image" name="imagen" type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={pending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                setPreview(file ? URL.createObjectURL(file) : "");
              }} />
            <p className="text-xs text-muted-foreground">JPEG, PNG, WebP o AVIF. Hasta 4 MB.</p>
            {preview ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                <PromotionImagePreview preview={preview} label="Celular" className="aspect-[3/2] object-[center_38%]" />
                <PromotionImagePreview preview={preview} label="Escritorio" className="aspect-[4/5] object-[52%_center]" />
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}><Save aria-hidden="true" />{pending ? "Guardando…" : "Crear promoción"}</Button>
      </div>
    </form>
  );
}

function PromotionImagePreview({ preview, label, className }: { preview: string; label: string; className: string }) {
  return (
    <figure className="space-y-1">
      {/* eslint-disable-next-line @next/next/no-img-element -- La vista previa usa un archivo local del formulario. */}
      <img src={preview} alt={`Recorte en ${label.toLowerCase()}`} className={`w-full rounded-lg object-cover ${className}`} />
      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  );
}
