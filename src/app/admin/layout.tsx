import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/barra-lateral-admin";
import { requireAdmin } from "@/lib/supabase/admin-auth";

export const metadata: Metadata = {
  title: {
    default: "Panel administrador",
    template: "%s | Admin Pesca Con Fe",
  },
  robots: {
    index: false,
    follow: false,
  },
};

// Layout del panel admin con sidebar fijo y area principal.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { role } = await requireAdmin("admin.access", { requireAal2: false });

  return (
    <div className="min-h-screen w-full bg-secondary [--admin-sidebar-width:13.5rem]">
      <AdminSidebar role={role} />
      <main className="min-w-0 px-3 pb-5 pt-3 [--card-padding:1rem] [--card-title-size:1.125rem] [--table-head-height:2.375rem] [--table-cell-padding-x:0.75rem] [--table-cell-padding-y:0.625rem] sm:px-4 lg:ml-(--admin-sidebar-width) lg:px-5 lg:pt-2">
        {children}
      </main>
    </div>
  );
}
