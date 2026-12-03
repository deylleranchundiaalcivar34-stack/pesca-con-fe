"use client";

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertTriangle, CheckCircle2, LoaderCircle, ShieldAlert, X } from "lucide-react";
import type { PermanentProductDeleteResult } from "@/app/admin/productos/acciones";
import type { Product } from "@/types/producto";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface DeleteProductDialogProps {
  product: Pick<Product, "name" | "sku">;
  pending: boolean;
  result: PermanentProductDeleteResult | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (confirmation: string) => void;
}

const confirmationText = "ELIMINAR";

export function DeleteProductDialog({
  product,
  pending,
  result,
  onOpenChange,
  onConfirm,
}: DeleteProductDialogProps) {
  const [confirmation, setConfirmation] = useState("");

  const isConfirmed = confirmation.trim().toUpperCase() === confirmationText;
  const deleted = result?.reason === "deleted";
  const ResultIcon = deleted ? CheckCircle2 : ShieldAlert;
  const HeaderIcon = pending ? LoaderCircle : deleted ? CheckCircle2 : AlertTriangle;

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!pending) onOpenChange(open);
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-dark-blue/60 backdrop-blur-sm data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-border bg-white p-6 shadow-2xl focus:outline-none data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0">
          <div className="flex items-start gap-3">
            <div className={`grid size-10 shrink-0 place-items-center rounded-full ${deleted ? "bg-green-100 text-green-800" : pending ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>
              <HeaderIcon className={`size-5 ${pending ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-xl font-black text-dark-blue">
                {deleted ? "Eliminación completada" : "Eliminar producto definitivamente"}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="mt-2 text-sm leading-6 text-muted-foreground">
                {deleted
                  ? "La operación finalizó. Revisa el resultado y cierra esta ventana para continuar."
                  : "Esta acción eliminará el producto inactivo, sus variantes, atributos e imágenes si no tiene relaciones que impidan el borrado. No se puede deshacer."}
              </DialogPrimitive.Description>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-destructive/20 bg-destructive/5 p-4">
            <p className="text-sm font-semibold text-dark-blue">{product.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">{product.sku}</p>
          </div>

          {!deleted ? <div className="mt-5">
            <Label htmlFor="delete-product-confirmation">
              Escribe <span className="font-black text-destructive">{confirmationText}</span> para confirmar
            </Label>
            <Input
              id="delete-product-confirmation"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              disabled={pending}
              autoComplete="off"
              className="mt-2"
            />
          </div> : null}

          {pending ? (
            <div className="mt-5 rounded-lg border border-primary/20 bg-primary/5 p-4" role="status" aria-live="polite">
              <p className="flex items-center gap-2 font-semibold text-dark-blue">
                <LoaderCircle className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Comprobando relaciones y eliminando el producto
              </p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Se revisan los pedidos de clientes, las reservas de stock y el historial de ventas. Espera mientras finaliza la operación.
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-primary/15" role="progressbar" aria-label="Comprobación y eliminación en curso">
                <div className="h-full w-full animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
              </div>
            </div>
          ) : result ? (
            <div
              className={`mt-5 rounded-lg border p-4 ${deleted ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}`}
              role={deleted ? "status" : "alert"}
              aria-live={deleted ? "polite" : "assertive"}
            >
              <p className={`flex items-center gap-2 font-semibold ${deleted ? "text-green-800" : "text-amber-900"}`}>
                <ResultIcon className="size-5 shrink-0" aria-hidden="true" />
                {deleted ? "Producto eliminado" : result.reason === "configuration" ? "Eliminación no disponible" : "El producto no se pudo eliminar"}
              </p>
              <p className="mt-2 text-sm leading-6 text-dark-blue">{result.message}</p>
            </div>
          ) : null}

          {!deleted ? <p className="mt-4 text-xs leading-5 text-muted-foreground">
            El servidor rechazará el borrado si el producto está activo, tiene pedidos,
            ventas físicas o una reserva de stock vigente.
          </p> : null}

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="outline" disabled={pending}>
                {deleted ? "Cerrar" : "Cancelar"}
              </Button>
            </DialogPrimitive.Close>
            {!deleted ? <Button
              type="button"
              variant="destructive"
              disabled={!isConfirmed || pending}
              onClick={() => onConfirm(confirmation)}
            >
              {pending ? "Comprobando y eliminando..." : result ? "Volver a comprobar" : "Eliminar definitivamente"}
            </Button> : null}
          </div>

          <DialogPrimitive.Close
            disabled={pending}
            className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground transition hover:bg-secondary hover:text-dark-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Cerrar confirmación"
          >
            <X className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
