"use client";

import HCaptcha from "@hcaptcha/react-hcaptcha";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const siteKey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY;
const isDevelopment = process.env.NODE_ENV === "development";
const developmentHost = "pesca-con-fe.localhost";
const compactViewport = "(max-width: 420px)";

type HCaptchaControlProps = {
  onTokenChange: (token: string | null) => void;
};

// La Sitekey es publica; la Secret key se configura exclusivamente en Supabase.
export function isHCaptchaConfigured() {
  return Boolean(siteKey);
}

export function HCaptchaControl({ onTokenChange }: HCaptchaControlProps) {
  if (!siteKey) return null;

  return <ConfiguredCaptcha sitekey={siteKey} onTokenChange={onTokenChange} />;
}

// El alias .localhost resuelve al mismo servidor local en el navegador.
function getDevelopmentCaptchaUrl() {
  if (!isDevelopment) return null;

  const currentUrl = new URL(window.location.href);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(currentUrl.hostname)) return null;

  currentUrl.hostname = developmentHost;
  return currentUrl.href;
}

function subscribeToViewport(onChange: () => void) {
  const media = window.matchMedia(compactViewport);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getCaptchaSize() {
  return window.matchMedia(compactViewport).matches ? "compact" : "normal";
}

function ConfiguredCaptcha({ sitekey, onTokenChange }: HCaptchaControlProps & { sitekey: string }) {
  const developmentUrl = useSyncExternalStore(
    () => () => {},
    getDevelopmentCaptchaUrl,
    () => isDevelopment ? undefined : null,
  );
  const size = useSyncExternalStore(subscribeToViewport, getCaptchaSize, () => "normal" as const);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (developmentUrl !== null || status !== "loading") return;

    const timeout = window.setTimeout(() => setStatus("error"), 12000);
    return () => window.clearTimeout(timeout);
  }, [attempt, developmentUrl, status]);

  if (developmentUrl) {
    return (
      <p className="rounded-md border border-border bg-secondary p-3 text-sm text-dark-blue">
        En desarrollo, abre esta página en el dominio local de Pesca Con Fe para usar el CAPTCHA. {" "}
        <a href={developmentUrl} className="font-semibold text-primary underline underline-offset-2">
          Abrir con hCaptcha
        </a>
      </p>
    );
  }

  return (
    <div className="space-y-2" data-testid="hcaptcha-control">
      {developmentUrl === null ? (
        <HCaptcha
          key={attempt}
          sitekey={sitekey}
          theme="dark"
          size={size}
          sentry={!isDevelopment}
          onReady={() => setStatus("ready")}
          onVerify={onTokenChange}
          onExpire={() => onTokenChange(null)}
          onError={() => {
            onTokenChange(null);
            setStatus("error");
          }}
        />
      ) : null}
      {status === "loading" ? (
        <p className="text-sm text-muted-foreground" role="status">Cargando verificación de seguridad…</p>
      ) : null}
      {status === "error" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-destructive" role="status">
          <span>No pudimos cargar la verificación de seguridad.</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onTokenChange(null);
              setStatus("loading");
              setAttempt((current) => current + 1);
            }}
          >
            Reintentar
          </Button>
        </div>
      ) : null}
    </div>
  );
}
