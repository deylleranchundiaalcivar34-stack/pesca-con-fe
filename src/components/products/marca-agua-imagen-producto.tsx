import type { SyntheticEvent } from "react";

// Evita las formas casuales de copiar una imagen sin bloquear el resto de la pagina.
export function preventProtectedImageAction(event: SyntheticEvent) {
  event.preventDefault();
}
