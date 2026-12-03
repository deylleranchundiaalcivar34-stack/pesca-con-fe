import Link from "next/link";
import { ChevronRight } from "lucide-react";

export default function ProductDetailLoading() {
  return (
    <div className="public-page-canvas min-h-[calc(100svh-4rem)] min-w-0" tabIndex={-1} role="status" aria-label="Cargando producto" aria-busy="true">
      <section className="border-b border-border bg-white py-4">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <Link href="/productos" className="shrink-0 hover:text-primary">
              Productos
            </Link>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            <span>Cargando producto…</span>
          </div>
        </div>
      </section>

      <section className="bg-white pb-10 pt-5 sm:pb-12 sm:pt-6">
        <div className="mx-auto grid w-full min-w-0 max-w-[1600px] grid-cols-1 gap-5 px-4 motion-safe:animate-pulse sm:gap-6 sm:px-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)] lg:items-start lg:gap-8 lg:px-8" aria-hidden="true">
          <div className="lg:h-[640px] xl:h-[680px]">
            <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row lg:h-full">
              <div className="order-2 flex w-full min-w-0 shrink-0 justify-center gap-2 overflow-hidden p-1 sm:order-1 sm:w-20 sm:flex-col sm:gap-3 sm:pr-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="aspect-square w-14 shrink-0 rounded-md border-2 border-border bg-white sm:w-16 sm:self-center"
                  />
                ))}
              </div>
              <div className="aspect-[4/3] w-full min-w-0 flex-none rounded-lg border border-border bg-white shadow-[0_18px_45px_rgb(5_44_101_/_0.12)] sm:order-2 sm:aspect-[5/4] sm:w-auto sm:flex-1 lg:aspect-auto lg:h-full" />
            </div>
          </div>

          <div className="flex min-h-[540px] min-w-0 flex-col rounded-xl border border-border bg-white p-4 shadow-[0_18px_45px_rgb(13_110_253_/_0.1)] sm:p-5 xl:min-h-[560px]">
            <div className="h-5 w-20 rounded-md bg-secondary" />
            <div className="mt-4 h-10 w-4/5 rounded-md bg-secondary" />
            <div className="mt-2 h-5 w-40 rounded-md bg-secondary" />
            <div className="mt-4 space-y-2">
              <div className="h-4 rounded-md bg-secondary" />
              <div className="h-4 w-5/6 rounded-md bg-secondary" />
              <div className="h-4 w-2/3 rounded-md bg-secondary" />
            </div>
            <div className="mt-auto border-t border-border pt-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="h-5 w-20 rounded-md bg-secondary" />
                  <div className="mt-1 h-9 w-28 rounded-md bg-secondary" />
                </div>
                <div className="h-6 w-24 rounded-full bg-secondary" />
              </div>
              <div className="mt-3 h-20 rounded-lg bg-secondary" />
              <div className="mt-3 h-10 w-36 rounded-md bg-secondary" />
              <div className="mt-3 h-11 rounded-md bg-secondary" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4">
              <div className="h-8 rounded-md bg-secondary" />
              <div className="h-8 rounded-md bg-secondary" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
