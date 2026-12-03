import Link from "next/link";
import { RedeemAdminInvitationForm } from "./formulario-invitacion";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { isAdminRole } from "@/lib/admin-permissions";

export async function AccountAdminAccess({ userId }: { userId: string }) {
  const supabase = await createClient();
  const origin = await supabase.rpc("es_cuenta_google_cliente");
  if (origin.error || origin.data !== false) {
    return <p className="text-muted-foreground">Esta cuenta tiene un perfil de cliente.</p>;
  }
  const { data } = await supabase.from("perfiles_admin").select("rol")
    .eq("id", userId).eq("activo", true).maybeSingle();
  const isAdmin = isAdminRole(data?.rol);
  return (
    <div className="max-w-xl space-y-4">
      <h2 className="text-2xl font-black text-dark-blue">Acceso administrativo</h2>
      {isAdmin ? (
        <>
          <p className="text-muted-foreground">Tu cuenta tiene acceso al panel. Para entrar, completa la verificación en dos pasos.</p>
          <Button asChild><Link href="/admin">Abrir panel administrador</Link></Button>
        </>
      ) : (
        <>
          <p className="leading-7 text-muted-foreground">El acceso al equipo es por invitación del dueño de la tienda. Si recibiste un código para tu correo, ingrésalo aquí para activar tu acceso.</p>
          <RedeemAdminInvitationForm />
        </>
      )}
    </div>
  );
}
