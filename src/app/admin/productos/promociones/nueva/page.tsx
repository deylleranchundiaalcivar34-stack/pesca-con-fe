import Link from "next/link";
import { ArrowLeft, CircleAlert } from "lucide-react";
import { PromotionForm } from "@/components/admin/formulario-promocion";
import { Button } from "@/components/ui/button";
import { getEcuadorDateKey } from "@/lib/operacion-admin";
import { getActivePromotionBlockMessage, PROMOTION_SETUP_MESSAGE } from "@/lib/promociones";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { getAdminPromotionCreationStatus } from "@/lib/supabase/promociones";

export default async function NewPromotionPage() {
  const { supabase } = await requireAdmin("catalog.write");
  const status = await getAdminPromotionCreationStatus(supabase);
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black text-dark-blue sm:text-[1.625rem]">Crear promoción</h1>
        <Button asChild variant="outline"><Link href="/admin/productos/promociones"><ArrowLeft aria-hidden="true" />Promociones</Link></Button>
      </header>
      {status.active || !status.available ? (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-white p-4 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-1 wrap-anywhere">
            <p className="font-semibold">No se puede crear una promoción por ahora</p>
            {status.active ? <p>{getActivePromotionBlockMessage(status.active, status.available)}</p> : null}
            {!status.available ? <p>{PROMOTION_SETUP_MESSAGE}</p> : null}
          </div>
        </div>
      ) : (
        <PromotionForm today={getEcuadorDateKey(new Date())} />
      )}
    </div>
  );
}
