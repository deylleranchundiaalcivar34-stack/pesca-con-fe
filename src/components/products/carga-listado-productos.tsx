export function ProductListingLoading() {
  return (
    <div className="grid gap-8 lg:grid-cols-[280px_1fr]" role="status" aria-label="Cargando productos">
      <div className="hidden h-96 rounded-lg border border-border bg-white shadow-sm lg:block" aria-hidden="true" />
      <div className="min-w-0 space-y-5" aria-hidden="true">
        <div className="h-24 rounded-lg border border-border bg-white shadow-sm" />
        <div className="grid gap-4 sm:grid-cols-2 min-[72rem]:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-80 rounded-lg border border-border bg-white shadow-sm" />
          ))}
        </div>
      </div>
    </div>
  );
}
