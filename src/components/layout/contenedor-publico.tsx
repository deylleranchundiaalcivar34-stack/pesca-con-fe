import type { ReactNode } from "react";
import { FloatingWhatsAppHelp } from "@/components/shared/ayuda-whatsapp-flotante";
import { PublicImageProtection } from "@/components/shared/proteccion-imagenes-publicas";
import { WelcomePromotionPopup } from "@/components/shared/popup-promocion-bienvenida";
import { Footer } from "./footer";
import { Header } from "./header";

// Envuelve paginas publicas sin leer cookies para mantener un shell cacheable.
export function PublicShell({ children, showWelcomePromotion = true }: { children: ReactNode; showWelcomePromotion?: boolean }) {
  return (
    <>
      <PublicImageProtection />
      <Header />
      <main className="public-page-canvas flex-1 bg-secondary pt-16">{children}</main>
      <Footer />
      <FloatingWhatsAppHelp />
      {showWelcomePromotion ? <WelcomePromotionPopup /> : null}
    </>
  );
}
