"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { History, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AdminPagination } from "@/components/admin/paginador-admin";
import { Button } from "@/components/ui/button";
import { getAdminPage } from "@/lib/paginacion-admin";
import {
  ADMIN_ACTIVITY_PERIODS,
  DEFAULT_ADMIN_ACTIVITY_PERIOD,
  type AdminActivityPage,
  type AdminActivityPeriod,
} from "@/lib/resumen-actividad-admin";

const dateFormatter = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Guayaquil",
});

type PageResult = { key: string; days: AdminActivityPeriod } & (
  | { data: AdminActivityPage; error?: never }
  | { data?: never; error: string }
);

export function AccountActivityButton({ memberId, name }: { memberId: string; name?: string }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={name ? `Ver actividad de ${name}` : "Ver mi actividad"}>
          <History aria-hidden="true" />
          {name ? "Ver actividad" : "Ver mi actividad"}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-dark-blue/50 backdrop-blur-[1px] motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border bg-white shadow-2xl outline-none motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0">
          <div className="shrink-0 bg-dark-blue p-4 pr-14 text-white sm:p-5 sm:pr-16">
            <Dialog.Title className="break-words text-xl font-bold sm:text-2xl">
              {name ? `Actividad de ${name}` : "Mi actividad"}
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-white/80">
              Acciones en productos y pedidos · Hora de Ecuador
            </Dialog.Description>
            <Dialog.Close className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" aria-label="Cerrar historial">
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <AccountActivityHistory memberId={memberId} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AccountActivityHistory({ memberId }: { memberId: string }) {
  const [days, setDays] = useState<AdminActivityPeriod>(DEFAULT_ADMIN_ACTIVITY_PERIOD);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<PageResult>();
  const list = useRef<HTMLDivElement>(null);
  const requestKey = `${memberId}:${days}:${page}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ persona: memberId, dias: String(days), pagina: String(page) });

    async function loadPage() {
      try {
        const response = await fetch(`/api/admin/actividad?${query}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data: AdminActivityPage = await response.json();
        if (!controller.signal.aborted) setResult({ key: requestKey, days, data });
      } catch {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, days, error: "No pudimos cargar la actividad." });
        }
      }
    }

    void loadPage();
    return () => controller.abort();
  }, [days, memberId, page, requestKey]);

  const current = result?.key === requestKey ? result : null;
  const data = current?.data;
  const pagination = data ?? (result?.days === days && result.data && !current ? getAdminPage(result.data.total, page) : null);

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-white px-4 py-3 sm:px-5" role="group" aria-label="Periodo de actividad">
        <span className="mr-1 text-xs font-medium text-muted-foreground">Últimos</span>
        {ADMIN_ACTIVITY_PERIODS.map((period) => (
          <Button
            key={period}
            type="button"
            size="sm"
            variant={days === period ? "default" : "outline"}
            aria-pressed={days === period}
            onClick={() => {
              if (days === period) return;
              setDays(period);
              setPage(1);
              list.current?.scrollTo({ top: 0 });
            }}
          >
            {period} días
          </Button>
        ))}
      </div>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5" aria-busy={!current}>
        {!current ? (
          <p className="flex min-h-24 items-center gap-2 py-4 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            Cargando actividad…
          </p>
        ) : current.error ? (
          <div className="flex min-h-24 flex-wrap items-center gap-3 py-4 text-sm">
            <p role="alert" className="text-muted-foreground">{current.error}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>Reintentar</Button>
          </div>
        ) : !data?.items.length ? (
          <p className="flex min-h-24 items-center py-4 text-sm text-muted-foreground">No hay actividad en este periodo.</p>
        ) : (
          <ul className="divide-y divide-border" aria-label="Movimientos de la cuenta">
            {data.items.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0 wrap-anywhere">
                  <p className="font-semibold text-dark-blue">{entry.action}</p>
                  {entry.resource ? <p className="text-foreground">{entry.resource}</p> : null}
                  {entry.detail ? <p className="text-xs text-muted-foreground">{entry.detail}</p> : null}
                </div>
                <time dateTime={entry.date} className="shrink-0 text-xs text-muted-foreground sm:pt-1">{dateFormatter.format(new Date(entry.date))}</time>
              </li>
            ))}
          </ul>
        )}
      </div>
      {pagination ? (
        <AdminPagination
          label="actividad de la cuenta"
          {...pagination}
          className="shrink-0 px-4 sm:px-5"
          onPageChange={(nextPage) => {
            setPage(nextPage);
            list.current?.scrollTo({ top: 0 });
          }}
        />
      ) : null}
    </>
  );
}
