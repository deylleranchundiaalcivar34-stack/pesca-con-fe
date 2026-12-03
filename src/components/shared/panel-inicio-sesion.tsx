"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import Link from "next/link";
import Image from "@/components/shared/imagen-optimizada";
import { useRouter } from "next/navigation";
import { Circle, CircleCheck, LoaderCircle, LockKeyhole, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HCaptchaControl, isHCaptchaConfigured } from "@/components/shared/captcha-hcaptcha";
import { notifyPublicSessionChange } from "@/lib/sesion-publica";
import { getPasswordValidationError, minimumPasswordLength, passwordRequirements } from "@/lib/seguridad-contrasena";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utilidades";
import { getPublicUserSummary } from "@/lib/usuario";
import { getAuthCallbackUrl } from "@/lib/autenticacion";
import googleButtonStyles from "./boton-google.module.css";

type LoginPanelProps = {
  accessMessage?: string;
  confirmed?: boolean;
  error?: string;
  googleEnabled?: boolean;
  mode?: "login" | "register";
  redirectTo?: string;
};

type StatusTone = "info" | "error";

// Traduce errores tecnicos de Supabase a mensajes claros para el cliente.
function getAuthErrorMessage(message?: string, code?: string) {
  if (!message) return "No pudimos completar la solicitud.";

  const normalized = message.toLowerCase();

  if (code === "email_address_not_authorized" || normalized.includes("email address not authorized")) {
    return "El correo de confirmación no pudo enviarse. El envío de correos de la tienda requiere configuración. Contacta a Pesca Con Fe.";
  }

  if (code === "over_email_send_rate_limit" || normalized.includes("email rate limit")) {
    return "Se alcanzó el límite temporal de correos. Espera un momento antes de volver a intentar.";
  }

  if (code === "captcha_failed" || normalized.includes("captcha")) {
    return "No pudimos validar la verificación de seguridad. Vuelve a completarla e inténtalo otra vez.";
  }

  if (normalized.includes("error sending confirmation email")) {
    return "No pudimos enviar el correo de confirmación. Intenta más tarde o contacta a Pesca Con Fe.";
  }

  if (normalized.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }

  if (normalized.includes("email not confirmed")) {
    return "Confirma tu correo antes de iniciar sesión.";
  }

  if (
    normalized.includes("user already registered") ||
    normalized.includes("already exists") ||
    normalized.includes("already registered")
  ) {
    return "Este correo ya está registrado. Intenta iniciar sesión.";
  }

  if (normalized.includes("database error saving new user")) {
    return "No pudimos guardar tu cuenta por un problema del servicio. Tus datos siguen en el formulario. Contacta a Pesca Con Fe si el problema continúa.";
  }

  return "No pudimos completar la solicitud. Revisa los datos e intenta nuevamente.";
}

// Convierte errores de ruta en mensajes visibles del formulario.
function getRouteErrorMessage(error?: string) {
  if (error === "config") {
    return "El inicio de sesión no está disponible en este momento.";
  }

  if (error === "unauthorized") {
    return "Tu cuenta no tiene acceso administrativo.";
  }

  if (error === "google") {
    return "No pudimos completar el acceso con Google. Vuelve a intentarlo o ingresa con tu correo y contraseña.";
  }

  if (error === "confirmacion") {
    return "No pudimos completar la confirmación. Abre el enlace más reciente en el navegador donde creaste tu cuenta. Si ya confirmaste tu correo, puedes iniciar sesión.";
  }

  return null;
}

// Intenta crear el cliente Supabase y devuelve un mensaje si falta configuracion.
function getSupabaseClientOrMessage() {
  try {
    return { supabase: createClient(), error: null };
  } catch {
    return { supabase: null, error: getRouteErrorMessage("config") };
  }
}

// Maneja login y registro con Supabase desde una misma interfaz.
export function LoginPanel({
  accessMessage,
  confirmed = false,
  error,
  googleEnabled = false,
  mode = "login",
  redirectTo = "/",
}: LoginPanelProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [isGooglePending, setIsGooglePending] = useState(false);
  const [loginCaptchaToken, setLoginCaptchaToken] = useState<string | null>(null);
  const [registerCaptchaToken, setRegisterCaptchaToken] = useState<string | null>(null);
  const [loginCaptchaVersion, setLoginCaptchaVersion] = useState(0);
  const [registerCaptchaVersion, setRegisterCaptchaVersion] = useState(0);
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerConfirmation, setRegisterConfirmation] = useState("");
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const registerRequirements = passwordRequirements.map(({ label, accepts }) => ({
    label,
    met: accepts(registerPassword),
  }));
  const passwordsMatch = registerPassword !== "" && registerPassword === registerConfirmation;
  const canRegister = hasAcceptedTerms && passwordsMatch && registerRequirements.every(({ met }) => met);
  const routeErrorMessage = getRouteErrorMessage(error);
  const initialStatusMessage = confirmed
    ? ["Correo confirmado. Ya puedes iniciar sesión.", accessMessage]
        .filter(Boolean)
        .join(" ")
    : routeErrorMessage ?? accessMessage ?? null;
  const [statusMessage, setStatusMessage] = useState<string | null>(
    initialStatusMessage,
  );
  const [statusTone, setStatusTone] = useState<StatusTone>(
    routeErrorMessage ? "error" : "info",
  );

  const showStatus = (message: string | null, tone: StatusTone = "error") => {
    setStatusTone(tone);
    setStatusMessage(message);
  };
  const redirectQuery =
    redirectTo === "/" ? "" : `&redirect=${encodeURIComponent(redirectTo)}`;
  const captchaIsRequired = isHCaptchaConfigured();

  const handleGoogleLogin = async () => {
    setIsPending(true);
    setIsGooglePending(true);
    setStatusMessage(null);
    const { supabase, error: configError } = getSupabaseClientOrMessage();
    if (!supabase) {
      setIsPending(false);
      setIsGooglePending(false);
      showStatus(configError);
      return;
    }
    try {
      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getAuthCallbackUrl(window.location.origin, redirectTo, true),
        },
      });
      if (googleError) {
        showStatus("No pudimos iniciar el acceso con Google. Intenta nuevamente o usa tu correo y contraseña.");
        setIsPending(false);
        setIsGooglePending(false);
      }
    } catch {
      showStatus("No pudimos conectar con Google. Revisa tu conexión e inténtalo otra vez.");
      setIsPending(false);
      setIsGooglePending(false);
    }
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsPending(true);
    setStatusMessage(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");

    if (captchaIsRequired && !loginCaptchaToken) {
      setIsPending(false);
      showStatus("Completa la verificacion de seguridad para continuar.");
      return;
    }

    const { supabase, error: configError } = getSupabaseClientOrMessage();

    if (!supabase) {
      setIsPending(false);
      showStatus(configError);
      return;
    }

    const response = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken: loginCaptchaToken ?? undefined },
    }).catch(() => null);

    if (captchaIsRequired) {
      setLoginCaptchaToken(null);
      setLoginCaptchaVersion((version) => version + 1);
    }
    setIsPending(false);

    if (!response) {
      showStatus("No pudimos conectar para iniciar sesión. Tus datos siguen en el formulario. Revisa tu conexión e inténtalo nuevamente.");
      return;
    }
    const { data: signInData, error: signInError } = response;
    if (signInError) {
      showStatus(getAuthErrorMessage(signInError.message, signInError.code));
      return;
    }

    toast.success("Sesión iniciada");
    notifyPublicSessionChange(
      signInData.user ? getPublicUserSummary(signInData.user) : undefined,
    );
    router.push(redirectTo);
    router.refresh();
  };

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsPending(true);
    setStatusMessage(null);

    const formData = new FormData(event.currentTarget);
    const firstName = String(formData.get("firstName") ?? "").trim();
    const lastName = String(formData.get("lastName") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const honeypot = String(formData.get("website") ?? "").trim();

    if (honeypot) {
      setIsPending(false);
      showStatus("No pudimos completar el registro. Intenta nuevamente.");
      return;
    }

    if (formData.get("acceptedTerms") !== "accepted") {
      setIsPending(false);
      showStatus("Acepta los términos y condiciones de Pesca Con Fe para crear tu cuenta.");
      return;
    }

    if (captchaIsRequired && !registerCaptchaToken) {
      setIsPending(false);
      showStatus("Completa la verificacion de seguridad para continuar.");
      return;
    }

    if (password !== confirmPassword) {
      setIsPending(false);
      showStatus("Las contraseñas no coinciden.");
      return;
    }

    const passwordError = getPasswordValidationError(password);
    if (passwordError) {
      setIsPending(false);
      showStatus(passwordError);
      return;
    }

    const { supabase, error: configError } = getSupabaseClientOrMessage();

    if (!supabase) {
      setIsPending(false);
      showStatus(configError);
      return;
    }

    const response = await supabase.auth.signUp({
      email,
      password,
      options: {
        captchaToken: registerCaptchaToken ?? undefined,
        emailRedirectTo: getAuthCallbackUrl(window.location.origin, redirectTo),
        data: {
          first_name: firstName,
          last_name: lastName,
          full_name: `${firstName} ${lastName}`.trim(),
        },
      },
    }).catch(() => null);

    if (captchaIsRequired) {
      setRegisterCaptchaToken(null);
      setRegisterCaptchaVersion((version) => version + 1);
    }
    setIsPending(false);

    if (!response) {
      showStatus("No pudimos conectar para crear la cuenta. Tus datos siguen en el formulario. Revisa tu conexión e inténtalo nuevamente.");
      return;
    }
    const { error: signUpError } = response;
    if (signUpError) {
      const normalizedError = signUpError.message.toLowerCase();
      const couldRevealExistingEmail =
        ["user_already_exists", "email_exists"].includes(signUpError.code ?? "") ||
        ["user already registered", "user already exists", "email already registered"].includes(normalizedError);

      showStatus(
        couldRevealExistingEmail
          ? "Si el registro se completa, recibirás un enlace para confirmar tu correo. Revisa también la carpeta de correo no deseado."
          : getAuthErrorMessage(signUpError.message, signUpError.code),
        couldRevealExistingEmail ? "info" : "error",
      );
      return;
    }

    // La respuesta es deliberadamente idéntica para un correo nuevo y uno ya
    // registrado, evitando que el formulario funcione como enumerador de cuentas.
    showStatus(
      "Si el registro se completa, recibirás un enlace para confirmar tu correo. Revisa también la carpeta de correo no deseado.",
      "info",
    );
  };

  const isLogin = mode === "login";

  return (
    <Card className="w-full max-w-lg border-primary/15 shadow-none">
      <CardHeader className="space-y-2">
        <CardTitle className="flex items-center gap-2 text-2xl">
          {isLogin ? (
            <LockKeyhole className="size-5 text-primary" aria-hidden="true" />
          ) : (
            <UserPlus className="size-5 text-primary" aria-hidden="true" />
          )}
          {isLogin ? "Ingresar" : "Crear cuenta"}
        </CardTitle>
        {!isLogin ? (
          <p className="text-sm leading-6 text-muted-foreground">
            Crea tu perfil para que tus compras sean más rápidas.
          </p>
        ) : null}
      </CardHeader>
      <CardContent>
        <div className="space-y-5">
          {statusMessage ? (
            <div
              className={cn(
                "rounded-md border p-3 text-sm",
                statusTone === "error"
                  ? "!border-destructive/30 bg-red-50 text-destructive"
                  : "border-primary/20 bg-secondary text-dark-blue",
              )}
              role={statusTone === "error" ? "alert" : "status"}
            >
              {statusMessage}
            </div>
          ) : null}

          {googleEnabled ? (
            <div className="space-y-4">
              <button type="button" className={googleButtonStyles.button} disabled={isPending}
                aria-busy={isGooglePending} onClick={handleGoogleLogin}>
                <Image src="/images/acceso/google.png" width={20} height={20} alt="" aria-hidden="true" className="size-5 object-contain" />
                <span>{isGooglePending ? "Conectando con Google…" : "Continuar con Google"}</span>
                <span className="flex size-5 items-center justify-center" aria-hidden="true">
                  {isGooglePending ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> : null}
                </span>
              </button>
              <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
                <span className="h-px flex-1 bg-border" />
                <span>O usa tu correo</span>
                <span className="h-px flex-1 bg-border" />
              </div>
            </div>
          ) : null}

          {isLogin ? (
            <form onSubmit={handleLogin} autoComplete="off" className="space-y-4">
              <div>
                <Label htmlFor="login-email">Correo</Label>
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  className="mt-2"
                  autoComplete="off"
                  required
                />
              </div>
              <div>
                <Label htmlFor="login-password">Contraseña</Label>
                <Input
                  id="login-password"
                  name="password"
                  type="password"
                  className="mt-2"
                  autoComplete="off"
                  required
                />
              </div>
              <HCaptchaControl key={loginCaptchaVersion} onTokenChange={setLoginCaptchaToken} />
              <Button asChild variant="link" className="h-auto justify-start px-0 text-sm">
                <Link href="/recuperar-contrasena">¿Olvidaste tu contraseña?</Link>
              </Button>
              <Button type="submit" className="w-full" size="lg" disabled={isPending}>
                Ingresar
              </Button>
            </form>
          ) : (
            <form onSubmit={handleRegister} autoComplete="off" className="space-y-4">
              <div className="absolute -left-[10000px] h-px w-px overflow-hidden opacity-0" aria-hidden="true">
                <Label htmlFor="register-website">Sitio web</Label>
                <Input
                  id="register-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="register-first-name">Nombre</Label>
                  <Input
                    id="register-first-name"
                    name="firstName"
                    className="mt-2"
                    autoComplete="off"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="register-last-name">Apellido</Label>
                  <Input
                    id="register-last-name"
                    name="lastName"
                    className="mt-2"
                    autoComplete="off"
                    required
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="register-email">Correo</Label>
                <Input
                  id="register-email"
                  name="email"
                  type="email"
                  className="mt-2"
                  autoComplete="off"
                  required
                />
              </div>
              <div>
                <Label htmlFor="register-password">Contraseña</Label>
                <Input
                  id="register-password"
                  name="password"
                  type="password"
                  className="mt-2"
                  autoComplete="new-password"
                  minLength={minimumPasswordLength}
                  onChange={(event) => setRegisterPassword(event.currentTarget.value)}
                  aria-describedby="register-password-help"
                  required
                />
                <ul id="register-password-help" aria-label="Requisitos de la contraseña" className="mt-3 space-y-1.5 text-xs leading-5">
                  {registerRequirements.map(({ label, met }) => {
                    const Icon = met ? CircleCheck : Circle;
                    return (
                      <li key={label} className={cn("flex items-center gap-2", met ? "font-medium text-emerald-700" : "text-muted-foreground")}>
                        <Icon aria-hidden="true" className="size-4 shrink-0" />
                        <span>{label}<span className="sr-only">{met ? ": cumplido" : ": pendiente"}</span></span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div>
                <Label htmlFor="register-confirm-password">Confirmar contraseña</Label>
                <Input
                  id="register-confirm-password"
                  name="confirmPassword"
                  type="password"
                  className="mt-2"
                  autoComplete="new-password"
                  minLength={minimumPasswordLength}
                  onChange={(event) => setRegisterConfirmation(event.currentTarget.value)}
                  aria-invalid={registerConfirmation !== "" && !passwordsMatch}
                  aria-describedby="register-confirm-password-help"
                  required
                />
                <p id="register-confirm-password-help" role="status" className={cn("mt-2 text-xs leading-5 empty:mt-0", passwordsMatch ? "text-emerald-700" : "text-destructive")}>
                  {registerConfirmation && (passwordsMatch ? "Las contraseñas coinciden." : "Las contraseñas no coinciden.")}
                </p>
              </div>
              <HCaptchaControl key={registerCaptchaVersion} onTokenChange={setRegisterCaptchaToken} />
              <div className="flex items-start gap-3 rounded-md border border-border bg-muted p-3">
                <input
                  id="register-accepted-terms"
                  name="acceptedTerms"
                  type="checkbox"
                  value="accepted"
                  checked={hasAcceptedTerms}
                  onChange={(event) => setHasAcceptedTerms(event.currentTarget.checked)}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  required
                />
                <div className="min-w-0">
                  <Label htmlFor="register-accepted-terms" className="cursor-pointer leading-5">
                    Acepto los términos y condiciones de Pesca Con Fe.
                  </Label>
                  <Link
                    href="/terminos-y-condiciones"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block w-fit text-sm font-semibold text-medium-blue underline underline-offset-2"
                  >
                    Leer los términos y condiciones <span className="sr-only">(abre en otra pestaña)</span>
                  </Link>
                </div>
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={isPending || !canRegister}>
                <UserPlus aria-hidden="true" />
                Crear cuenta
              </Button>
            </form>
          )}

          <div className="rounded-md bg-secondary p-3 text-center text-sm text-muted-foreground">
            {isLogin ? "¿No tienes cuenta?" : "¿Ya tienes cuenta?"}{" "}
            <Button asChild variant="link" className="h-auto p-0 font-bold">
              <Link
                href={
                  isLogin
                    ? `/login?mode=register${redirectQuery}`
                    : `/login${redirectTo === "/" ? "" : `?redirect=${encodeURIComponent(redirectTo)}`}`
                }
              >
                {isLogin ? "Crear cuenta" : "Ingresar"}
              </Link>
            </Button>
          </div>

          <Button asChild variant="ghost" className="w-full">
            <Link href="/">Volver a la tienda</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
