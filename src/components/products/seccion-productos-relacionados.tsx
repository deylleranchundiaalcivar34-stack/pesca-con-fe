import type { Product } from "@/types/producto";
import { RelatedProducts } from "@/components/products/productos-relacionados";
import { SectionHeading } from "@/components/shared/encabezado-seccion";
import { getRelatedProducts } from "@/lib/supabase/data";

const relatedDescription =
  "Productos de la misma rama del catálogo, priorizados desde la clasificación más cercana.";

// La consulta de recomendaciones no retrasa la imagen ni la información principal.
export async function RelatedProductsSection({ product }: { product: Product }) {
  let related: Product[];
  try {
    related = await getRelatedProducts(product);
  } catch {
    // Las recomendaciones son complementarias; la ficha sigue disponible si fallan.
    return null;
  }
  if (!related.length) return null;

  const closestCatalogNode = product.catalogPath[product.catalogPath.length - 1];
  const catalogHref = product.catalogPath.length
    ? `/productos/${product.catalogPath.map((item) => item.slug).join("/")}`
    : "/productos";

  return (
    <section className="bg-white py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading title="También puede interesarte" description={relatedDescription} />
        <div className="mt-8">
          <RelatedProducts
            products={related}
            viewMoreHref={catalogHref}
            viewMoreLabel={closestCatalogNode?.name || product.subcategory || product.category}
          />
        </div>
      </div>
    </section>
  );
}

export function RelatedProductsLoading() {
  return (
    <section className="bg-white py-14 sm:py-16" aria-busy="true" aria-label="Cargando productos relacionados">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading title="También puede interesarte" description={relatedDescription} />
        <div className="mt-8 flex gap-4 overflow-hidden motion-safe:animate-pulse" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="w-[82vw] max-w-[310px] shrink-0 overflow-hidden rounded-xl border border-border bg-white sm:w-[calc((100%_-_1rem)/2)] sm:max-w-none lg:w-[calc((100%_-_2rem)/3)] xl:w-[calc((100%_-_3rem)/4)]">
              <div className="aspect-[4/3] bg-secondary" />
              <div className="space-y-3 p-4">
                <div className="h-3 w-24 rounded bg-secondary" />
                <div className="h-10 rounded bg-secondary" />
                <div className="h-4 w-28 rounded bg-secondary" />
                <div className="h-24 rounded bg-secondary" />
                <div className="h-9 rounded bg-secondary" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
