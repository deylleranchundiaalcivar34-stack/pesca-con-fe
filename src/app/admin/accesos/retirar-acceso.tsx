"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useActionState } from "react";
import { Loader2, UserRoundMinus } from "lucide-react";
import { retireAdminAccess } from "./acciones";
import { Button } from "@/components/ui/button";

export function RetireAdminAccessButton({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(retireAdminAccess, {});
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" size="icon" className="size-9 text-destructive hover:text-destructive" aria-label={`Quitar acceso a ${name}`} title="Quitar acceso">
          <UserRoundMinus aria-hidden="true" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-dark-blue/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-border bg-white p-6 shadow-2xl"
          onEscapeKeyDown={(event) => { if (pending) event.preventDefault(); }}
          onInteractOutside={(event) => { if (pending) event.preventDefault(); }}>
          <Dialog.Title className="text-xl font-black text-dark-blue">Quitar acceso administrativo</Dialog.Title>
          <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
            <strong className="text-dark-blue">{name}</strong> dejará de poder usar el panel administrativo. Conservará su cuenta de cliente, sus pedidos y el historial de su actividad.
          </Dialog.Description>
          <form action={action} className="mt-5 space-y-4">
            <input type="hidden" name="usuario" value={id} />
            {state.message ? <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">{state.message}</p> : null}
            {pending ? <p role="status" className="flex items-center gap-2 text-sm text-dark-blue"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Retirando el acceso…</p> : null}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Dialog.Close asChild><Button type="button" variant="outline" disabled={pending}>Cancelar</Button></Dialog.Close>
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending ? "Retirando acceso…" : "Confirmar y quitar acceso"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
