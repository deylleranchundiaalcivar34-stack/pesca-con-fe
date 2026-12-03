import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocumentPage } from "@/components/shared/pagina-documento-legal";
import { businessConfig } from "@/data/datos-negocio";
import { legalResponsibleName } from "@/data/documentos-legales";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Información sobre el uso de la cuenta, el catálogo, los pedidos, los pagos y la atención de compras en Pesca Con Fe.",
  alternates: { canonical: "/terminos-y-condiciones" },
};

export default function TermsPage() {
  return <LegalDocumentPage title="Términos y condiciones"
    introduction="Estas condiciones explican el funcionamiento de la tienda y los pasos para consultar productos, generar pedidos y recibir atención sobre una compra."
    sections={[
      { id: "tienda", title: "1. Identificación de la tienda", content: <>
        <p>Pesca Con Fe es una tienda de artículos de pesca, indumentaria y camping en Shushufindi, Ecuador. La gestión de la tienda y la atención al público están a cargo de <strong>{legalResponsibleName}</strong>. El establecimiento y los canales de atención se indican al final de esta página y en <Link href="/contacto">Contacto</Link>.</p>
      </> },
      { id: "cuenta", title: "2. Uso de la cuenta y del sitio", content: <>
        <p>Puedes explorar el catálogo y preparar tu carrito sin iniciar sesión. Para generar un pedido necesitas una cuenta, con los datos necesarios para identificarte y gestionar la compra. Puedes acceder con el método disponible que elijas, incluido Google cuando esté habilitado.</p>
        <p>Facilita información correcta y utiliza únicamente cuentas y medios de pago que estés autorizado a usar. Protege tu contraseña y los accesos de Google, y avisa a la tienda si detectas un uso que no reconoces.</p>
        <p>Las cuentas nuevas son cuentas de cliente. El acceso administrativo se concede mediante una invitación del dueño y requiere verificación en dos pasos. El uso del sitio debe respetar las cuentas, la información y los sistemas de otras personas.</p>
      </> },
      { id: "catalogo", title: "3. Productos, variantes y precios", content: <>
        <p>Revisa el modelo, color, tamaño, presentación y demás características antes de agregar un producto. Las imágenes sirven para identificarlo; la apariencia puede variar según la iluminación y la pantalla.</p>
        <p>Los precios se muestran en dólares de Estados Unidos. El precio, cantidad, descuentos aplicables y costo de entrega se presentan en el resumen de la compra. Revisa el total y el método de pago antes de generar el pedido.</p>
        <p>La disponibilidad puede cambiar entre la consulta y la confirmación. Si se detecta un problema de existencias, de datos o un error de catálogo que afecte tu pedido, la tienda te informará para acordar cómo continuar. Los cambios de importe posteriores requieren tu conformidad.</p>
        <p>Las promociones tienen sus propias condiciones y vigencia, que puedes consultar en la oferta y en <Link href="/preguntas-frecuentes">Preguntas frecuentes</Link>.</p>
      </> },
      { id: "pedidos", title: "4. Generación y seguimiento de pedidos", content: <>
        <p>Al generar el pedido se crea una referencia para su gestión y seguimiento. Revisa los datos de contacto y, cuando corresponda, la dirección de entrega y los datos de facturación. La preparación y entrega se coordinan según la disponibilidad y la confirmación del pago.</p>
        <p>Puedes consultar el estado en <Link href="/mi-cuenta?seccion=pedidos">Mis pedidos</Link>. Si necesitas corregir datos, cambiar o cancelar una compra, comunícate con la tienda e indica su referencia. La atención dependerá del estado de preparación, pago o envío, respetando los derechos que correspondan.</p>
      </> },
      { id: "pagos", title: "5. Pagos y comprobantes", content: <>
        <p>Utiliza los métodos de pago que aparezcan habilitados en el proceso de compra. En pagos por transferencia, sigue los datos bancarios mostrados por la tienda y envía el comprobante por el canal indicado. El negocio verifica el pago antes de confirmarlo.</p>
        <p>Cuando PayPhone esté habilitado, el pago se procesa mediante su plataforma y la confirmación depende del resultado informado por el proveedor. Puedes consultar con la tienda cualquier diferencia entre el cobro y el estado del pedido.</p>
        <p>Conserva la referencia del pedido y el comprobante de pago para solicitar atención. La tienda no te pedirá contraseñas ni códigos de acceso para revisar una compra.</p>
      </> },
      { id: "entrega", title: "6. Envío y retiro en local", content: <>
        <p>Los envíos se gestionan mediante {businessConfig.shippingService} para los destinos disponibles. El costo se muestra antes de generar el pedido. Facilita una dirección completa y un teléfono de contacto para coordinar la entrega.</p>
        <p>Los tiempos se coordinan según el destino, la preparación y el servicio de transporte. La tienda te informará sobre el seguimiento y las incidencias que se conozcan.</p>
        <p>El retiro en local no tiene costo de envío. Espera la confirmación de que tu pedido está listo antes de acudir a {businessConfig.location}, {businessConfig.city}.</p>
      </> },
      { id: "atencion", title: "7. Cambios, devoluciones y garantías", content: <>
        <p>Para solicitar un cambio, devolución, cancelación o atención de garantía, contacta a la tienda con la referencia del pedido y una descripción de lo ocurrido. Si recibiste un producto equivocado, dañado o con un posible defecto, incluye la información y las imágenes que permitan revisar el caso.</p>
        <p>Antes de enviar un producto de vuelta, coordina con la tienda el procedimiento y la dirección de recepción. La atención y la solución se comunicarán según el caso y la normativa aplicable. Estas condiciones no limitan los derechos obligatorios de las personas consumidoras.</p>
      </> },
      { id: "privacidad", title: "8. Información personal", content: <>
        <p>El uso de los datos de cuenta, Google, contacto y pedidos se explica en la <Link href="/politica-de-privacidad">Política de privacidad</Link>. Allí se indican también los canales para solicitar atención sobre tu información personal.</p>
      </> },
      { id: "consultas", title: "9. Consultas y actualizaciones", content: <>
        <p>Puedes comunicarte a <a href={`mailto:${businessConfig.email}`}>{businessConfig.email}</a> o por los canales de <Link href="/contacto">Contacto</Link>. Conserva el resumen y las condiciones aplicables al generar tu pedido.</p>
        <p>La fecha de versión de estas condiciones aparece al inicio de la página. Cualquier cambio que afecte una compra ya generada se atenderá respetando lo acordado y los derechos aplicables en Ecuador.</p>
      </> },
    ]} />;
}
