"use client";

import { useActionState, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { activateAdminAccess } from "./activar-acceso";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RedeemAdminInvitationForm() {
  const [state, action, pending] = useActionState(activateAdminAccess, {});
  const [code, setCode] = useState("");
  return (
    <form action={action} className="space-y-4 rounded-lg border border-border bg-white p-4 sm:p-5">
      <div>
        <Label htmlFor="codigo-invitacion">Código de invitación</Label>
        <Input id="codigo-invitacion" name="codigo" className="mt-2 font-mono uppercase"
          placeholder="PCF-…" value={code} onChange={(event) => setCode(event.target.value)}
          maxLength={64} autoComplete="off" autoCapitalize="characters" spellCheck={false} required readOnly={pending}
          aria-describedby="ayuda-codigo-invitacion" />
        <p id="ayuda-codigo-invitacion" className="mt-2 text-xs leading-5 text-muted-foreground">
          Usa la invitación para el correo de esta cuenta. Cada código se usa una sola vez y vence a las 48 horas.
        </p>
      </div>
      {state.message ? <p role="alert" className="rounded-md border border-destructive/20 bg-red-50 p-3 text-sm text-destructive">{state.message}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
        {pending ? "Comprobando invitación…" : "Activar acceso administrativo"}
      </Button>
    </form>
  );
}
