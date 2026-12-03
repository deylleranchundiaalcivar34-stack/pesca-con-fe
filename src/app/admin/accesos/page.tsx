import type { Metadata } from "next";
import { revokeAdminInvitation } from "./acciones";
import { AccountActivityButton } from "./actividad-cuenta";
import { CreateAdminInvitationForm } from "./formulario-invitacion";
import { RetireAdminAccessButton } from "./retirar-acceso";
import { AdminPagination } from "@/components/admin/paginador-admin";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { adminNameCollator, paginateAdminRows, readAdminPage } from "@/lib/paginacion-admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { readAdminTeam, readPendingAdminInvitations } from "@/lib/supabase/actividad-admin";

export const metadata: Metadata = { title: "Accesos y actividad" };

type AccessQuery = {
  resultado?: string;
  equipo?: string;
  invitaciones?: string;
};

type AccessList = "equipo" | "invitaciones";

const results: Record<string, string> = {
  revocada: "Invitación cancelada. Su código ya no puede utilizarse.",
  acceso_retirado: "Acceso administrativo retirado. La cuenta continúa disponible como cliente.",
  ya_retirado: "Esta cuenta ya tenía el acceso administrativo retirado.",
  error: "No pudimos cancelar la invitación. Puede haber sido utilizada o cancelada antes. Actualiza la página y revisa su estado.",
};

const dateFormatter = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil",
});

export default async function AdminAccessPage({ searchParams }: { searchParams: Promise<AccessQuery> }) {
  const { supabase, role, userId } = await requireAdmin();
  const canManage = hasAdminPermission(role, "roles.manage");
  const params = await searchParams;
  const [team, invitations] = await Promise.all([
    canManage ? readAdminTeam(supabase) : null,
    canManage ? readPendingAdminInvitations(supabase, readAdminPage(params.invitaciones)) : null,
  ]);
  const activeMembers = (team ?? []).filter((member) => member.activo)
    .sort((first, second) => adminNameCollator.compare(first.nombre_completo, second.nombre_completo));
  const membersPage = paginateAdminRows(activeMembers, readAdminPage(params.equipo));

  function pageHref(section: AccessList, page: number) {
    const pages = { equipo: membersPage.page, invitaciones: invitations?.page ?? 1 };
    const query = new URLSearchParams();
    for (const key of ["equipo", "invitaciones"] as const) {
      const target = key === section ? page : pages[key];
      if (target > 1) query.set(key, String(target));
    }
    return query.size ? `/admin/accesos?${query}` : "/admin/accesos";
  }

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
              <h2 className="font-semibold text-dark-blue">Invitaciones pendientes</h2>
              {invitations?.error ? <p role="status" className="text-sm text-muted-foreground">No pudimos cargar las invitaciones. Actualiza la página.</p> : null}
              {!invitations?.error && !invitations?.total ? <p className="text-sm text-muted-foreground">No hay invitaciones pendientes.</p> : null}
              {invitations?.items.map((invitation) => (
                <article key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="font-semibold text-dark-blue">{invitation.correo}</p>
                    <p className="text-muted-foreground">Vence el {dateFormatter.format(new Date(invitation.vence_en))}</p>
                  </div>
                  <form action={revokeAdminInvitation}>
                    <input type="hidden" name="invitacion" value={invitation.id} />
                    <Button type="submit" variant="outline" size="sm">Cancelar invitación</Button>
                  </form>
                </article>
              ))}
              {invitations && !invitations.error ? <AdminPagination label="invitaciones pendientes" {...invitations} hrefForPage={(page) => pageHref("invitaciones", page)} /> : null}
            </div>
          </CardContent>
        </Card>
      ) : null}
      {canManage && membersPage.total ? (
        <Card>
          <CardHeader><CardTitle>Cuentas del equipo</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {membersPage.items.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-semibold text-dark-blue">{member.nombre_completo}</p>
                    <p className="mt-1 text-muted-foreground">{member.rol === "dueno" ? "Dueño · Cuenta protegida" : "Administrador · Acceso activo"}</p>
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    {member.rol === "admin" && member.id !== userId ? <RetireAdminAccessButton id={member.id} name={member.nombre_completo} /> : null}
                    <AccountActivityButton memberId={member.id} name={member.nombre_completo} />
                  </div>
                </li>
              ))}
            </ul>
            <AdminPagination label="cuentas del equipo" {...membersPage} hrefForPage={(page) => pageHref("equipo", page)} />
          </CardContent>
        </Card>
      ) : null}
      {!canManage ? (
        <Card>
          <CardHeader><CardTitle>Mi actividad</CardTitle></CardHeader>
          <CardContent><AccountActivityButton memberId={userId} /></CardContent>
        </Card>
      ) : null}
    </div>
  );
}
