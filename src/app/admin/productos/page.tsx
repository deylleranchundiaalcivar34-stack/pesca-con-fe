import { AdminProductTable } from "@/components/admin/tabla-productos-admin";
import { getAdminProductSummaries, getBrands } from "@/lib/supabase/data";
import { adminNameCollator } from "@/lib/paginacion-admin";

// Pagina admin que carga productos para gestionarlos.
export default async function AdminProductsPage() {
  const [products, registeredBrands] = await Promise.all([
    getAdminProductSummaries({ includeImage: true }),
    getBrands(),
  ]);
  const brandOptions = [...new Set([
    ...registeredBrands.map((brand) => brand.nombre),
    ...products.map((product) => product.brand).filter(Boolean),
  ])].sort(adminNameCollator.compare);

  return (
    <div className="space-y-3 lg:[@media(max-height:760px)]:space-y-2">
      <header>
        <h1 className="text-2xl font-black text-dark-blue sm:text-[1.625rem]">Productos</h1>
        <p className="mt-1 text-sm text-muted-foreground">Busca, filtra, edita, desactiva o elimina productos inactivos.</p>
      </header>
      <AdminProductTable
        products={products}
        brandOptions={brandOptions}
      />
    </div>
  );
}
