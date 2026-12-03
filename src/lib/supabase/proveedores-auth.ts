import "server-only";
import { getSupabaseEnv } from "./env";

// Auth publica qué proveedores están habilitados, sin exponer sus credenciales.
export async function isGoogleAuthEnabled() {
  const config = getSupabaseEnv();
  if (!config) return false;
  try {
    const response = await fetch(`${config.supabaseUrl.replace(/\/$/, "")}/auth/v1/settings`, {
      headers: { apikey: config.supabasePublishableKey },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const settings = await response.json();
    return settings?.external?.google === true;
  } catch {
    return false;
  }
}
