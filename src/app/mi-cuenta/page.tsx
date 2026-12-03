import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, MapPin, PackageSearch, ShieldCheck, UserRound } from "lucide-react";
import { AccountAdminAccess } from "./acceso-administrativo";
import { logout } from "@/app/auth/acciones";
import { PublicShell } from "@/components/layout/contenedor-publico";
import { AddressBook } from "@/components/profile/libreta-direcciones";
import { ProfileForm } from "@/components/profile/formulario-perfil";
import { AccountAvatar } from "@/components/profile/avatar-cuenta";
import { StatusBadge } from "@/components/shared/insignia-estado";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DELIVERY_TYPE_LABELS } from "@/lib/constantes";
import { getCustomerOrders } from "@/lib/supabase/data";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import {
  getCustomerAddresses,
  getCustomerProfile,
  getPublicUserSummary,
} from "@/lib/usuario";
import { cn, formatCurrency, formatDate } from "@/lib/utilidades";
import type { PublicUserSummary } from "@/types/usuario";

export const metadata: Metadata = {
  title: "Mi cuenta",
  description: "Gestiona tu perfil y tus pedidos en Pesca Con Fe.",
};

type AccountSearchParams = {
  seccion?: string | string[];
  resultado?: string;
  correo?: string;
};

const accountLinks = [
  { href: "/mi-cuenta?seccion=perfil", label: "Mi perfil", icon: UserRound, key: "perfil" },
  { href: "/mi-cuenta?seccion=acceso", label: "Acceso administrativo", icon: ShieldCheck, key: "acceso" },
  {
    href: "/mi-cuenta?seccion=pedidos",
    label: "Mis pedidos",
    icon: PackageSearch,
    key: "pedidos",
  },
  {
    href: "/mi-cuenta?seccion=direcciones",
    label: "Direcciones",
    icon: MapPin,
    key: "direcciones",
  },
];

// Calcula iniciales para el avatar de cuenta.
function getInitials(user: PublicUserSummary) {
  const source = user.fullName ?? user.email ?? "Usuario";
  const parts = source.split(" ").filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase();
}

// Decide que seccion de cuenta mostrar segun query string.
function getSection(searchParams: AccountSearchParams) {
  const value = Array.isArray(searchParams.seccion)
    ? searchParams.seccion[0]
    : searchParams.seccion;

  if (value === "perfil" || value === "direcciones" || value === "acceso") {
    return value;
  }

  return "pedidos";
}

// Carga usuario, perfil y direcciones para la pagina de cuenta.
async function getAccountUser() {
  if (!hasSupabaseEnv()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [profile, origin] = await Promise.all([
    getCustomerProfile(supabase, user.id),
    supabase.rpc("es_cuenta_google_cliente"),
  ]);
  return { ...getPublicUserSummary(user, profile), isGoogleCustomer: origin.error || typeof origin.data !== "boolean" ? true : origin.data };
}

// Navegacion lateral de las secciones de cuenta.
function Sidebar({
  activeSection,
  user,
}: {
  activeSection: string;
  user: PublicUserSummary;
}) {
  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <div className="flex items-center gap-4">
        <AccountAvatar src={user.avatarUrl} initials={getInitials(user)} />
        <div className="min-w-0">
          <p className="truncate font-bold text-dark-blue">
            {user.fullName ?? user.email ?? "Mi cuenta"}
          </p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>

      <div className="my-8 h-px bg-border" />

      <nav className="grid gap-2" aria-label="Mi cuenta">
        {accountLinks.filter((item) => item.key !== "acceso" || !user.isGoogleCustomer).map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.key;

          return (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold transition",
                isActive
                  ? "bg-dark-blue text-white"
                  : "text-muted-foreground hover:bg-secondary hover:text-dark-blue",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="my-8 h-px bg-border" />

      <form action={logout}>
        <Button
          type="submit"
          variant="ghost"
          className="w-full justify-start text-muted-foreground"
        >
          <LogOut aria-hidden="true" />
          Cerrar sesion
        </Button>
      </form>
    </aside>
  );
}

// Estado vacio cuando el cliente aun no tiene pedidos.
function EmptyOrders() {
  return (
    <Card>
      <CardContent className="py-12 text-center">
        <PackageSearch className="mx-auto size-12 text-primary" aria-hidden="true" />
        <h2 className="mt-4 text-2xl font-black text-dark-blue">No tienes pedidos</h2>
        <p className="mx-auto mt-3 max-w-lg text-muted-foreground">
          Cuando hagas una compra, podras revisar aqui el estado de tu pedido.
        </p>
        <Button asChild className="mt-6">
          <Link href="/productos">Ver productos</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

// Lista pedidos del cliente dentro de Mi cuenta.
function OrdersList({
  orders,
}: {
  orders: Awaited<ReturnType<typeof getCustomerOrders>>;
}) {
  if (!orders.length) {
    return <EmptyOrders />;
  }

  return (
    <div className="grid gap-4">
      {orders.map((order) => (
        <Card key={order.id}>
          <CardContent className="p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-bold text-dark-blue">{order.code}</p>
                <p className="text-sm text-muted-foreground">{formatDate(order.createdAt)}</p>
              </div>
              <StatusBadge status={order.status} />
            </div>
            <div className="mt-4 grid gap-2">
              {order.items.map((item, index) => (
                <div
                  key={`${order.id}-${item.productId}-${item.variantId ?? "base"}-${index}`}
                  className="flex justify-between gap-4 text-sm"
                >
                  <span className="text-muted-foreground">
                    {item.productName} x{item.quantity}
                  </span>
                  <span className="font-semibold">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="text-muted-foreground">
                <p>{DELIVERY_TYPE_LABELS[order.deliveryType]}</p>
                {order.discount > 0 ? <p className="font-semibold text-emerald-700">Bienvenida 10%: -{formatCurrency(order.discount)}</p> : null}
              </div>
              <span className="text-lg font-black text-dark-blue">
                {formatCurrency(order.total)}
              </span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// Pagina de cuenta con perfil, direcciones y pedidos.
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<AccountSearchParams>;
}) {
  const [user, params] = await Promise.all([getAccountUser(), searchParams]);
  const activeSection = getSection(params);
  if (activeSection === "acceso" && user.isGoogleCustomer) {
    redirect("/mi-cuenta?seccion=perfil");
  }
  const [orders, addresses] = await Promise.all([
    activeSection === "pedidos" ? getCustomerOrders(user.id) : Promise.resolve([]),
    activeSection === "direcciones"
      ? createClient().then((supabase) => getCustomerAddresses(supabase, user.id))
      : Promise.resolve([]),
  ]);

  return (
    <PublicShell>
      <section className="bg-white py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-black text-dark-blue">Mi cuenta</h1>
          {params.correo === "confirmado" ? (
            <p role="status" className="mt-4 rounded-md bg-secondary p-3 text-sm text-dark-blue">Correo confirmado. Tu cuenta está lista para usar.</p>
          ) : null}

          <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
            <Sidebar activeSection={activeSection} user={user} />

            <section>
              {activeSection === "acceso" ? <AccountAdminAccess userId={user.id} /> : null}
              {activeSection === "pedidos" ? (
                <>
                  <div className="mb-6">
                    <h2 className="text-2xl font-black text-dark-blue">Mis pedidos</h2>
                    <p className="text-muted-foreground">Historial de todos tus pedidos</p>
                  </div>
                  <OrdersList orders={orders} />
                </>
              ) : null}

              {activeSection === "perfil" ? (
                <>
                  <div className="mb-6">
                    <h2 className="text-2xl font-black text-dark-blue">Mi perfil</h2>
                    <p className="text-muted-foreground">
                      Actualiza los datos que usaremos para agilizar tus pedidos.
                    </p>
                  </div>
                  <ProfileForm user={user} />
                </>
              ) : null}

              {activeSection === "direcciones" ? (
                <>
                  <div className="mb-6">
                    <h2 className="text-2xl font-black text-dark-blue">Direcciones</h2>
                    <p className="text-muted-foreground">
                      Guarda tus direcciones para agilizar tus pedidos.
                    </p>
                  </div>
                  <AddressBook addresses={addresses} />
                </>
              ) : null}
            </section>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
