import type { Metadata } from "next";
import { revokeAdminInvitation } from "./acciones";
import { CreateAdminInvitationForm } from "./formulario-invitacion";
import { RetireAdminAccessButton } from "./retirar-acceso";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { ORDER_STATUS_LABELS } from "@/lib/constantes";
import { requireAdmin } from "@/lib/supabase/admin-auth";

export const metadata: Metadata = { title: "Accesos y actividad" };

type Invitation = {
  id: string;
  correo: string;
  estado: "pendiente" | "utilizada" | "revocada" | "vencida";
  creada_en: string;
  vence_en: string;
};

type Activity = {
  id: number;
  fecha: string;
  administrador: string;
  evento: string;
  recurso: string;
  referencia: string;
  cambios: string[];
  estado: string | null;
  pago_confirmado: boolean;
};

type TeamMember = { id: string; nombre_completo: string; rol: "dueno" | "admin"; activo: boolean };

const invitationStates = { pendiente: "Pendiente", utilizada: "Utilizada", revocada: "Cancelada", vencida: "Vencida" };
const results: Record<string, string> = {
  revocada: "Invitación cancelada. Su código ya no puede utilizarse.",
  acceso_retirado: "Acceso administrativo retirado. La cuenta continúa disponible como cliente.",
  ya_retirado: "Esta cuenta ya tenía el acceso administrativo retirado.",
  error: "No pudimos cancelar la invitación. Puede haber sido utilizada o cancelada antes. Actualiza la página y revisa su estado.",
};

const eventLabels: Record<string, string> = {
  "insert.productos": "Creó un producto",
  "update.productos": "Editó un producto",
  "delete.productos": "Eliminó un producto",
  "update.pedidos": "Actualizó un pedido",
  "invitacion_admin.creada": "Creó una invitación administrativa",
  "invitacion_admin.utilizada": "Activó su acceso administrativo",
  "invitacion_admin.revocada": "Canceló una invitación administrativa",
  "acceso_admin.retirado": "Retiró un acceso administrativo",
};

const fieldLabels: Record<string, string> = {
  nombre: "nombre", sku: "SKU", precio: "precio", precio_oferta: "oferta", stock: "existencias",
  descripcion: "descripción", caracteristicas: "características", marca_id: "marca",
  catalogo_nodo_id: "clasificación", activo: "visibilidad", destacado: "destacado",
  youtube_video_id: "video", nombre_opcion_base: "nombre de la opción base",
};

const orderStates: Record<string, string> = ORDER_STATUS_LABELS;

const dateFormatter = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil",
});

export default async function AdminAccessPage({ searchParams }: { searchParams: Promise<{ resultado?: string }> }) {
  const { supabase, role, userId } = await requireAdmin();
  const canManage = hasAdminPermission(role, "roles.manage");
  const [params, history, invitations, team] = await Promise.all([
    searchParams,
    supabase.rpc("historial_acceso_admin"),
    canManage ? supabase.rpc("listar_invitaciones_admin") : null,
    canManage ? supabase.from("perfiles_admin").select("id,nombre_completo,rol,activo")
      .order("nombre_completo").limit(100).returns<TeamMember[]>() : null,
  ]);
  const entries = Array.isArray(history.data) ? history.data as Activity[] : [];
  const invitationList = Array.isArray(invitations?.data) ? invitations.data as Invitation[] : [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black text-dark-blue sm:text-3xl">Accesos y actividad</h1>
      {params.resultado && Object.hasOwn(results, params.resultado) ? (
        <p role="status" className="rounded-lg border border-border bg-white p-4 text-sm">{results[params.resultado]}</p>
      ) : null}
      {canManage ? (
        <Card>
          <CardHeader><CardTitle>Invitar a un administrador</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-6 text-muted-foreground">Genera un código para el correo de la persona que incorporas al equipo. La persona lo activa desde Mi cuenta → Acceso administrativo.</p>
            <CreateAdminInvitationForm />
            <div className="space-y-3 border-t border-border pt-4">
              <h2 className="font-semibold text-dark-blue">Invitaciones recientes</h2>
              {invitations?.error ? <p role="status" className="text-sm text-muted-foreground">No pudimos cargar las invitaciones. Actualiza la página.</p> : null}
              {!invitations?.error && !invitationList.length ? <p className="text-sm text-muted-foreground">Todavía no has generado invitaciones.</p> : null}
              {invitationList.map((invitation) => (
                <article key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="font-semibold text-dark-blue">{invitation.correo}</p>
                    <p className="text-muted-foreground">{invitationStates[invitation.estado]} · Vencimiento: {dateFormatter.format(new Date(invitation.vence_en))}</p>
                  </div>
                  {invitation.estado === "pendiente" ? (
                    <form action={revokeAdminInvitation}>
                      <input type="hidden" name="invitacion" value={invitation.id} />
                      <Button type="submit" variant="outline" size="sm">Cancelar invitación</Button>
                    </form>
                  ) : null}
                </article>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
      {canManage && team?.data?.length ? (
        <Card>
          <CardHeader><CardTitle>Cuentas del equipo</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {team.data.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-semibold text-dark-blue">{member.nombre_completo}</p>
                    <p className="mt-1 text-muted-foreground">{member.rol === "dueno" ? "Dueño · Cuenta protegida" : member.activo ? "Administrador · Acceso activo" : "Cliente · Acceso administrativo retirado"}</p>
                  </div>
                  {member.rol === "admin" && member.activo && member.id !== userId ? <RetireAdminAccessButton id={member.id} name={member.nombre_completo} /> : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader><CardTitle>{canManage ? "Actividad del equipo" : "Mi actividad"}</CardTitle></CardHeader>
        <CardContent>
          {history.error ? <p className="text-sm text-muted-foreground">El historial no está disponible en este momento.</p> : null}
          {!history.error && entries.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay actividad registrada.</p> : null}
          <ul className="divide-y divide-border">
            {entries.map((item) => {
              const changes = item.cambios.map((field) => fieldLabels[field]).filter(Boolean).join(", ");
              const action = item.pago_confirmado ? "Confirmó el pago de un pedido" : eventLabels[item.evento] ?? "Actualizó un registro";
              return (
                <li key={item.id} className="py-3 text-sm [overflow-wrap:anywhere]">
                  <p><strong className="text-dark-blue">{item.administrador}</strong> · {action}</p>
                  {item.recurso ? <p className="text-dark-blue">{item.recurso}</p> : null}
                  {changes ? <p className="text-muted-foreground">Campos editados · {changes}</p> : null}
                  {item.estado && orderStates[item.estado] ? <p className="text-muted-foreground">Estado · {orderStates[item.estado]}</p> : null}
                  <time dateTime={item.fecha} className="text-xs text-muted-foreground">{dateFormatter.format(new Date(item.fecha))}</time>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
