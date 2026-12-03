"use client";

import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPasswordValidationError, passwordPolicyHint } from "@/lib/seguridad-contrasena";
import { createClient } from "@/lib/supabase/client";

// Permite definir una contrasena nueva unicamente desde el enlace de Supabase.
export function PasswordResetForm() {
  const router = useRouter();
  const [isReady, setIsReady] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [isPending, setIsPending] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    // Una sesión normal nunca habilita este formulario. Supabase emite este
    // evento únicamente al consumir el enlace de recuperación.
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (mounted && event === "PASSWORD_RECOVERY") {
        setIsReady(Boolean(session));
        setIsChecking(false);
      }

      if (mounted && event === "SIGNED_OUT") {
        setIsReady(false);
      }
    });

    // Espera al intercambio del enlace antes de mostrarlo como inválido.
    void supabase.auth.initialize().then(({ error }) => {
      if (mounted) {
        if (error) setIsReady(false);
        setIsChecking(false);
      }
    }).catch(() => {
      if (mounted) {
        setIsReady(false);
        setIsChecking(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isReady || isPending || isSaved) return;
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    const passwordError = getPasswordValidationError(password);
    if (passwordError) {
      setMessage(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }

    setIsPending(true);
    setMessage(null);
    let passwordSaved = false;
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        if (error.code === "same_password") {
          setMessage("La nueva contraseña debe ser diferente de la anterior.");
        } else if (error.code === "weak_password") {
          setMessage(passwordPolicyHint);
        } else {
          setMessage("No pudimos actualizar la contraseña. Solicita un enlace nuevo.");
        }
        return;
      }

      passwordSaved = true;
      setIsSaved(true);
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        setMessage("Tu contraseña se guardó, pero no pudimos cerrar la sesión. Cierra la sesión antes de volver a ingresar.");
        return;
      }
      router.replace("/login?passwordReset=1");
      router.refresh();
    } catch {
      setMessage(passwordSaved
        ? "Tu contraseña se guardó, pero no pudimos cerrar la sesión. Cierra la sesión antes de volver a ingresar."
        : "No pudimos conectar para actualizar la contraseña. Tus datos se conservan; vuelve a intentar.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Card className="w-full max-w-md border-primary/15 shadow-none">
      <CardHeader className="space-y-2">
        <CardTitle className="flex items-center gap-2 text-2xl">
          <KeyRound className="size-5 text-primary" aria-hidden="true" />
          Nueva contraseña
        </CardTitle>
        <p className="text-sm leading-6 text-muted-foreground">
          Elige una contraseña nueva para tu cuenta.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {isSaved ? (
          <div role="status" className="space-y-3 rounded-md border border-primary/20 bg-secondary p-3 text-sm text-dark-blue">
            <p>Tu contraseña se actualizó correctamente.</p>
            {message ? <p>{message}</p> : null}
            <Link href="/login" className="font-semibold underline">Volver a iniciar sesión</Link>
          </div>
        ) : isChecking ? (
          <p role="status" className="text-sm text-muted-foreground">Comprobando el enlace de recuperación…</p>
        ) : !isReady ? (
          <div role="alert" className="rounded-md border border-primary/20 bg-secondary p-3 text-sm text-dark-blue">
            <p>Este enlace no es válido o expiró. Solicita uno nuevo para continuar.</p>
            <p className="mt-2">Si lo abriste en otro navegador o dispositivo, vuelve al navegador donde solicitaste el cambio.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
            {message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null}
            <div>
              <Label htmlFor="new-password">Nueva contraseña</Label>
              <Input
                id="new-password"
                name="password"
                type="password"
                className="mt-2"
                autoComplete="new-password"
                minLength={8}
                aria-describedby="new-password-help"
                required
              />
              <p id="new-password-help" className="mt-2 text-xs leading-5 text-muted-foreground">
                {passwordPolicyHint}
              </p>
            </div>
            <div>
              <Label htmlFor="confirm-new-password">Confirmar contraseña</Label>
              <Input
                id="confirm-new-password"
                name="confirmPassword"
                type="password"
                className="mt-2"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={isPending} aria-busy={isPending}>
              {isPending ? "Guardando contraseña…" : "Guardar nueva contraseña"}
            </Button>
          </form>
        )}
        <Button asChild variant="ghost" className="w-full">
          <Link href="/recuperar-contrasena">Solicitar otro enlace</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
