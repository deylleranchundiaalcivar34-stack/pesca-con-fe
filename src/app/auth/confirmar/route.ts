import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthDestination } from "@/lib/autenticacion";

export async function GET(request: NextRequest) {
  const login = new URL("/login", request.nextUrl.origin);
  const code = request.nextUrl.searchParams.get("code");
  const google = request.nextUrl.searchParams.get("proveedor") === "google";
  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const next = request.nextUrl.searchParams.get("siguiente");
        let destination = getAuthDestination(next, google
          ? "/mi-cuenta?seccion=perfil"
          : "/mi-cuenta?seccion=perfil&correo=confirmado");
        if (google && (destination === "/admin" || destination.startsWith("/admin/"))) {
          destination = "/mi-cuenta?seccion=perfil";
        }
        return NextResponse.redirect(new URL(destination, request.nextUrl.origin));
      }
    } catch {
      // El formulario informa cómo recuperar la confirmación.
    }
  }

  login.searchParams.set("error", google ? "google" : "confirmacion");
  return NextResponse.redirect(login);
}
