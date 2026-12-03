"use client";

import Image from "@/components/shared/imagen-optimizada";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  BadgePercent,
  Boxes,
  ClipboardList,
  FileSpreadsheet,
  Home,
  LogOut,
  Menu,
  PackagePlus,
  ShieldCheck,
  ShoppingBag,
  Tags,
  UsersRound,
} from "lucide-react";
import { logout } from "@/app/auth/acciones";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { AdminPermission, AdminRole } from "@/lib/admin-permissions";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utilidades";

const adminLinks: Array<{
  href: string;
  label: string;
  icon: typeof BarChart3;
  permission: AdminPermission;
}> = [
  { href: "/admin", label: "Dashboard", icon: BarChart3, permission: "dashboard.read" },
  { href: "/admin/productos", label: "Productos", icon: Boxes, permission: "catalog.write" },
  { href: "/admin/marcas", label: "Marcas", icon: Tags, permission: "catalog.write" },
  { href: "/admin/pedidos", label: "Pedidos", icon: ShoppingBag, permission: "orders.read" },
];

const productLinks: typeof adminLinks = [
  { href: "/admin/productos/nuevo", label: "Crear producto", icon: PackagePlus, permission: "catalog.write" },
  { href: "/admin/productos/descontar", label: "Descontar unidades", icon: ClipboardList, permission: "catalog.write" },
  { href: "/admin/inventario", label: "Exportar inventario", icon: FileSpreadsheet, permission: "inventory.export" },
  { href: "/admin/productos/promociones", label: "Promociones", icon: BadgePercent, permission: "catalog.write" },
];

const borderlessFocus = "focus-visible:underline focus-visible:ring-0 focus-visible:ring-offset-0";

export function AdminSidebar({ role }: { role: AdminRole }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-white lg:ml-(--admin-sidebar-width)">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-0.5 sm:px-4 lg:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="size-8 shrink-0 lg:hidden" aria-label="Abrir menú de administración">
                  <Menu aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="flex flex-col overflow-y-auto bg-dark-blue text-white">
                <SheetHeader>
                  <SheetTitle className="text-white">Panel administrador</SheetTitle>
                </SheetHeader>
                <SidebarContent pathname={pathname} role={role} mobile onNavigate={() => setMenuOpen(false)} />
              </SheetContent>
            </Sheet>
          </div>
          <nav aria-label="Accesos y seguridad" className="ml-auto flex flex-wrap justify-end gap-1.5 sm:shrink-0 sm:gap-2">
            <Button asChild variant={pathname === "/admin/accesos" ? "secondary" : "ghost"} size="sm"
              className={cn("h-8 gap-1.5 px-2 text-xs sm:px-3 sm:text-sm", borderlessFocus)}>
              <Link href="/admin/accesos" aria-current={pathname === "/admin/accesos" ? "page" : undefined}>
                <UsersRound aria-hidden="true" />Accesos y actividad
              </Link>
            </Button>
            <Button asChild variant={pathname === "/admin/seguridad" ? "secondary" : "ghost"} size="sm"
              className={cn("h-8 gap-1.5 px-2 text-xs sm:px-3 sm:text-sm", borderlessFocus)}>
              <Link href="/admin/seguridad" aria-current={pathname === "/admin/seguridad" ? "page" : undefined}>
                <ShieldCheck aria-hidden="true" />Seguridad
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-(--admin-sidebar-width) overflow-y-auto overscroll-contain border-r border-white/10 bg-dark-blue p-3 text-white lg:block">
        <SidebarContent pathname={pathname} role={role} />
      </aside>
    </>
  );
}

// Comparte el contenido entre sidebar de escritorio y menu movil.
function SidebarContent({
  pathname,
  role,
  mobile = false,
  onNavigate,
}: {
  pathname: string;
  role: AdminRole;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const visibleLinks = adminLinks.filter((item) => hasAdminPermission(role, item.permission));

  return (
    <div className={cn("flex min-h-full flex-col", mobile && "mt-4 min-h-0 flex-1")}>
      {!mobile ? <Brand /> : null}

      <nav className={cn("grid grid-cols-1 gap-1", !mobile && "mt-4")} aria-label="Administrador">
        {visibleLinks.map((item) => {
          const isProducts = item.href === "/admin/productos";
          const children = isProducts ? productLinks.filter((link) => hasAdminPermission(role, link.permission)) : [];
          const hasActiveChild = children.some((link) => pathname === link.href || pathname.startsWith(`${link.href}/`));
          const isActive = !hasActiveChild && (pathname === item.href || (item.href !== "/admin" && pathname.startsWith(`${item.href}/`)));

          return (
            <div key={item.href}>
              <Button asChild variant="ghost" size={mobile ? "default" : "sm"} className={cn(
                "w-full justify-start text-white hover:bg-white/10 hover:text-white",
                isActive && "bg-gold text-dark-blue shadow-sm hover:bg-gold hover:text-dark-blue",
                hasActiveChild && "text-gold hover:text-gold",
              )}>
                <Link href={item.href} aria-current={pathname === item.href ? "page" : undefined} onClick={onNavigate}>
                  <item.icon aria-hidden="true" />{item.label}
                </Link>
              </Button>
              {children.length ? (
                <ul className="mt-1 ml-4 grid grid-cols-1 gap-1 border-l border-white/20 pl-1.5" aria-label="Opciones de Productos">
                  {children.map((child) => (
                    <li key={child.href}>
                      <Button asChild variant="ghost" size="sm" className={cn(
                        "h-auto min-h-9 w-full justify-start gap-1 px-1.5 py-1.5 text-left whitespace-normal text-white/90 hover:bg-white/10 hover:text-white",
                        borderlessFocus,
                        (pathname === child.href || pathname.startsWith(`${child.href}/`)) && "bg-gold/10 text-gold hover:bg-gold/15 hover:text-gold",
                      )}>
                        <Link href={child.href} aria-current={pathname === child.href ? "page" : undefined} onClick={onNavigate}>
                          <child.icon aria-hidden="true" />{child.label}
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2 pt-4">
        <Button asChild variant="premium" size={mobile ? "default" : "sm"} className="w-full">
          <Link href="/">
            <Home aria-hidden="true" />
            Volver a la tienda
          </Link>
        </Button>
        <form action={logout}>
          <Button type="submit" variant="secondary" size={mobile ? "default" : "sm"} className="w-full">
            <LogOut aria-hidden="true" />
            Cerrar sesión
          </Button>
        </form>
      </div>
    </div>
  );
}

// Muestra la marca del panel en modo normal o compacto.
function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2.5">
      <span
        className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden"
      >
        <Image
          src="/images/logos/logo-negro-nuevo2.webp"
          alt=""
          fill
          sizes="56px"
          className="object-contain"
          priority
        />
      </span>
      <span>
        <span className="block text-base font-bold text-white">Pesca Con Fe</span>
        <span className="block text-xs text-white/60">Panel administrador</span>
      </span>
    </Link>
  );
}
