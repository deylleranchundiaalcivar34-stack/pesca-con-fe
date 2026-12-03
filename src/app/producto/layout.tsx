import type { ReactNode } from "react";
import { PublicShell } from "@/components/layout/contenedor-publico";

// Conserva la estructura pública al pasar de la carga a la ficha y entre productos.
export default function ProductLayout({ children }: { children: ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
