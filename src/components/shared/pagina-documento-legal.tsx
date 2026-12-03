import type { ReactNode } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/layout/contenedor-publico";
import { businessConfig } from "@/data/datos-negocio";
import { legalDocumentLinks, legalDocumentVersion, legalResponsibleName } from "@/data/documentos-legales";

type LegalSection = { id: string; title: string; content: ReactNode };

export function LegalDocumentPage({ title, introduction, sections }: {
  title: string;
  introduction: string;
  sections: LegalSection[];
}) {
  return (
    <PublicShell showWelcomePromotion={false}>
      <section className="border-b border-border bg-white py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Pesca Con Fe</p>
          <h1 className="mt-3 text-3xl font-black text-dark-blue sm:text-4xl">{title}</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">{introduction}</p>
          <p className="mt-4 text-xs text-muted-foreground">Versión del {legalDocumentVersion}</p>
        </div>
      </section>
      <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10 lg:px-8">
        <aside className="min-w-0 rounded-xl border border-border bg-white p-5 lg:sticky lg:top-24">
          <h2 className="font-bold text-dark-blue">En esta página</h2>
          <nav aria-label={`Contenido de ${title}`} className="mt-3 grid gap-2">
            {sections.map((section) => <a key={section.id} href={`#${section.id}`} className="rounded-sm text-sm leading-6 text-muted-foreground transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{section.title}</a>)}
          </nav>
          <div className="mt-5 space-y-2 border-t border-border pt-4">
            {legalDocumentLinks.map((item) => <Link key={item.href} href={item.href} className="block text-sm font-semibold leading-6 text-primary hover:underline">{item.label}</Link>)}
          </div>
        </aside>
        <article className="min-w-0 space-y-8 rounded-xl border border-border bg-white p-5 [overflow-wrap:anywhere] sm:p-8">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24">
              <h2 className="text-xl font-bold text-dark-blue">{section.title}</h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground [&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-dark-blue [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">{section.content}</div>
            </section>
          ))}
          <section className="rounded-lg bg-secondary p-4 sm:p-5" aria-label="Contacto de la tienda">
            <h2 className="font-bold text-dark-blue">Contacto de Pesca Con Fe</h2>
            <address className="mt-2 space-y-1 text-sm not-italic leading-7 text-muted-foreground">
              <p>Responsable de gestión y atención: {legalResponsibleName}</p>
              <p>{businessConfig.location}, {businessConfig.city}, {businessConfig.country}.</p>
              <p><a className="font-semibold text-primary underline" href={`mailto:${businessConfig.email}`}>{businessConfig.email}</a></p>
              <p>Teléfonos: {businessConfig.phones.join(" / ")}</p>
              <p><Link className="font-semibold text-primary underline" href="/contacto">Ver los canales de contacto y la ubicación</Link></p>
            </address>
          </section>
        </article>
      </div>
    </PublicShell>
  );
}
