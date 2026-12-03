"use client";

import { useActionState, useState } from "react";
import { Copy, KeyRound, Loader2 } from "lucide-react";
import { createAdminInvitation } from "./acciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const dates = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil" });
export function CreateAdminInvitationForm() {
  const [state, action, pending] = useActionState(createAdminInvitation, {});
  const [email, setEmail] = useState("");
  const [copiedCode, setCopiedCode] = useState<string>();
  const [copyError, setCopyError] = useState(false);
  async function copy() {
    if (!state.code) return;
    try { await navigator.clipboard.writeText(state.code); setCopiedCode(state.code); setCopyError(false); }
    catch { setCopyError(true); }
  }
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-3">
        <div>
          <Label htmlFor="correo-invitado">Correo de la persona invitada</Label>
          <Input id="correo-invitado" name="correo" type="email" required maxLength={254} className="mt-2 max-w-lg"
            value={email} onChange={(event) => setEmail(event.target.value)} readOnly={pending} autoComplete="off" />
          <p className="mt-2 text-xs leading-5 text-muted-foreground">El código solo funcionará con ese correo. Generar otro para la misma persona cancela el anterior.</p>
        </div>
        {state.message ? <p role="alert" className="text-sm text-destructive">{state.message}</p> : null}
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
          {pending ? "Generando código…" : "Generar invitación"}
        </Button>
      </form>
      {state.code && !pending ? (
        <div role="status" className="space-y-3 rounded-lg border border-primary/20 bg-secondary p-4">
          <p className="text-sm font-semibold text-dark-blue">Invitación creada para {state.email}</p>
          <code className="block select-all break-all rounded-md border border-border bg-white p-3 font-mono text-sm font-bold text-dark-blue">{state.code}</code>
          <Button type="button" variant="outline" onClick={copy}><Copy aria-hidden="true" />{copiedCode === state.code ? "Código copiado" : "Copiar código"}</Button>
          {copyError ? <p className="text-sm text-muted-foreground">Selecciona el código y cópialo manualmente.</p> : null}
          <p className="text-xs leading-5 text-muted-foreground">Comparte este código directamente con la persona invitada. Se muestra una sola vez{state.expiresAt ? ` y vence el ${dates.format(new Date(state.expiresAt))}` : ""}.</p>
        </div>
      ) : null}
    </div>
  );
}
