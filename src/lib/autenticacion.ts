// Solo destinos conocidos dentro de la tienda después de autenticar al usuario.
export function getAuthDestination(value?: string | null, fallback = "/mi-cuenta?seccion=perfil") {
  if (
    value === "/checkout" ||
    value === "/preguntas-frecuentes#hacer-pregunta" ||
    value === "/admin" ||
    value?.startsWith("/admin/")
  ) {
    return value;
  }
  return fallback;
}

export function getAuthCallbackUrl(origin: string, destination: string, google = false) {
  const callback = new URL("/auth/confirmar", origin);
  if (destination !== "/") callback.searchParams.set("siguiente", destination);
  if (google) callback.searchParams.set("proveedor", "google");
  return callback.toString();
}
