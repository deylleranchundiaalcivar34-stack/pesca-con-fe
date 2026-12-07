import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicShell } from "@/components/layout/contenedor-publico";
import { HeroSection } from "@/components/home/seccion-principal";
import { HomeAnnouncementStrip } from "@/components/home/franja-anuncio-inicio";
import { CategoryCard } from "@/components/home/tarjeta-categoria";
import { BrandStrip } from "@/components/home/franja-marcas";
import { BenefitsSection } from "@/components/home/seccion-beneficios";
import { InstagramNewsSection } from "@/components/home/seccion-noticias-instagram";
import { SectionHeading } from "@/components/shared/encabezado-seccion";
import { BackToTopButton } from "@/components/shared/boton-volver-arriba";
import { ProductGrid } from "@/components/products/cuadricula-productos";
import { Button } from "@/components/ui/button";
import { getCategories, getHomeProducts } from "@/lib/supabase/data";
import { getActivePromotion } from "@/lib/supabase/promociones";

const categoryOrder = ["canas", "carretes", "senuelos", "indumentaria"];

// Ordena categorias de inicio en el orden comercial deseado.
function getCategoryPosition(slug: string) {
  const position = categoryOrder.indexOf(slug);
  return position === -1 ? categoryOrder.length : position;
}

export default async function HomePage() {
  const [categories, products, promotion] = await Promise.all([
    getCategories(),
    getHomeProducts(),
    getActivePromotion(),
  ]);
  const homeCategories = [...categories].sort(
    (first, second) => getCategoryPosition(first.slug) - getCategoryPosition(second.slug),
  );
  const hasFeaturedProducts = products.some((product) => product.isFeatured);

  return (
    <PublicShell>
      {promotion ? <HomeAnnouncementStrip event={promotion} /> : null}
      <HeroSection />

      <section className="home-deferred-section bg-white py-10 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            title="Equípate para cada jornada"
            description="Todo lo que necesitas para pescar con más confianza, comodidad y preparación."
            align="center"
          />
          <div className="mt-8 grid gap-5 sm:mt-10 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {homeCategories.map((category) => (
              <CategoryCard key={category.slug} category={category} />
            ))}
          </div>
        </div>
      </section>

      <section className="home-deferred-section bg-dark-blue bg-[linear-gradient(rgb(5_44_101_/_0.78),rgb(5_44_101_/_0.78)),url('/images/banners/banner-3.webp')] bg-cover bg-center py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <BrandStrip />
        </div>
      </section>

      <section className="home-deferred-section bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              title={hasFeaturedProducts ? "Recomendados para pescadores" : "Últimos productos agregados"}
              description={
                hasFeaturedProducts
                  ? "Descubre nuestros destacados y las novedades del catálogo."
                  : "Explora las novedades del catálogo de Pesca Con Fe."
              }
            />
            <Button asChild variant="outline">
              <Link href="/productos">
                Ver catálogo
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          {products.length ? (
            <ProductGrid products={products} variant="home" />
          ) : (
            <p className="rounded-lg border border-dashed border-border bg-white p-6 text-center text-sm text-muted-foreground">
              Aún no hay productos disponibles.
            </p>
          )}
        </div>
      </section>

      <InstagramNewsSection />
      <BenefitsSection />
      <BackToTopButton />
    </PublicShell>
  );
}
