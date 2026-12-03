import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocumentPage } from "@/components/shared/pagina-documento-legal";
import { businessConfig } from "@/data/datos-negocio";
import { legalResponsibleName } from "@/data/documentos-legales";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Conoce qué datos utiliza Pesca Con Fe, cómo funciona el acceso con Google y cómo solicitar atención sobre tu información personal.",
  alternates: { canonical: "/politica-de-privacidad" },
};

export default function PrivacyPolicyPage() {
  return <LegalDocumentPage title="Política de privacidad"
    introduction="Aquí explicamos qué información utiliza Pesca Con Fe al navegar, crear una cuenta, iniciar sesión con Google o realizar un pedido, y cómo puedes comunicarte sobre tus datos."
    sections={[
      { id: "responsable", title: "1. Responsable y contacto", content: <>
        <p><strong>{legalResponsibleName}</strong>, a cargo de la gestión de Pesca Con Fe, es el responsable del tratamiento de los datos personales que gestiona la tienda y de la atención de las solicitudes sobre esa información. Nuestro establecimiento se encuentra en {businessConfig.location}, {businessConfig.city}, Ecuador.</p>
        <p>Para consultas o solicitudes sobre tu información, escribe a <a href={`mailto:${businessConfig.email}`}>{businessConfig.email}</a>. Los demás canales de atención están en <Link href="/contacto">Contacto</Link>.</p>
      </> },
      { id: "datos", title: "2. Información que recibimos", content: <ul>
        <li><strong>Cuenta:</strong> nombre, apellido, correo e identificador de usuario. Si eliges una contraseña, la creación y validación de las credenciales se realiza mediante el servicio de autenticación.</li>
        <li><strong>Acceso con Google:</strong> identificador de la cuenta, nombre, correo, información de verificación y foto de perfil cuando el proveedor la facilita.</li>
        <li><strong>Pedidos:</strong> productos, variantes, cantidades, importes, método y estado del pago, datos de contacto y, cuando corresponde, cédula y datos de entrega o facturación. Las direcciones guardadas incluyen provincia, ciudad, dirección y referencias que ingreses.</li>
        <li><strong>Atención:</strong> consultas, comprobantes y mensajes que decidas enviar por los canales de la tienda.</li>
        <li><strong>Funcionamiento y seguridad:</strong> sesión, carrito y favoritos del navegador, así como registros técnicos que pueden incluir dirección IP, dispositivo, fecha y actividad necesaria para detectar errores o abuso. Las cuentas del equipo generan registros de sus operaciones administrativas.</li>
      </ul> },
      { id: "google", title: "3. Cómo usamos el acceso con Google", content: <>
        <p>Al elegir <strong>Continuar con Google</strong>, Google verifica tu identidad y comparte los datos básicos de perfil autorizados para crear o reconocer tu cuenta de cliente. Usamos el nombre y correo para identificarte y asociar tus pedidos, y la foto para mostrar tu perfil cuando está disponible.</p>
        <p>El acceso de Google utilizado por esta tienda se limita al perfil básico y correo. La tienda no solicita permisos para leer mensajes de Gmail, archivos de Drive, contactos o calendario, ni recibe tu contraseña de Google.</p>
        <p>Los datos recibidos de Google se destinan a estas funciones de la cuenta. No los vendemos ni los utilizamos para publicidad personalizada o entrenamiento de modelos de inteligencia artificial.</p>
        <p>Puedes gestionar la conexión desde <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">las conexiones de tu cuenta de Google</a>. Si también quieres solicitar la eliminación de los datos que conserva la tienda, utiliza el contacto indicado en esta política.</p>
      </> },
      { id: "finalidades", title: "4. Para qué se utilizan los datos", content: <>
        <ul>
          <li>Crear tu cuenta, mantener la sesión y permitirte consultar tu perfil y pedidos.</li>
          <li>Preparar la compra, comprobar pagos y coordinar la entrega o el retiro.</li>
          <li>Responder consultas, atender incidencias y conservar los registros necesarios de las operaciones.</li>
          <li>Proteger las cuentas, controlar los permisos del equipo y detectar errores o intentos de abuso.</li>
        </ul>
        <p>El tratamiento se apoya, según la finalidad, en las medidas necesarias para atender tu solicitud y ejecutar la compra, el cumplimiento de obligaciones legales y el consentimiento cuando corresponde a una función opcional. Puedes consultar el catálogo sin crear una cuenta; para generar un pedido se necesita la información correspondiente a la compra.</p>
      </> },
      { id: "proveedores", title: "5. Servicios para tu compra y atención", content: <>
        <p>Según la función que elijas, utilizamos estos servicios para identificar tu cuenta, atenderte y completar tu compra:</p>
        <ul>
          <li><strong>Google:</strong> acceso con tu cuenta y foto de perfil. Cuando se cargan mapas o videos, el servicio recibe la información técnica necesaria para mostrarlos.</li>
          <li><strong>WhatsApp:</strong> mensajes, datos de contacto y comprobantes que decidas enviar para consultar o dar seguimiento a tu compra.</li>
          <li><strong>Servientrega:</strong> nombre, contacto y dirección necesarios para entregar tu pedido cuando elijas envío.</li>
          <li><strong>PayPhone:</strong> información y referencias necesarias para procesar el pago cuando el método esté habilitado y lo selecciones. Los datos de tarjeta se ingresan en su plataforma.</li>
        </ul>
        <p>El sitio también utiliza proveedores técnicos para alojamiento, gestión de cuentas, almacenamiento, distribución de imágenes y seguridad. Estos servicios procesan la información necesaria para su funcionamiento. Los contenidos externos que se carguen pueden recibir información técnica del navegador.</p>
        <p>Algunos servicios operan y tratan información fuera de Ecuador. Puedes consultar los destinatarios y sus funciones a través del correo de atención indicado en esta política. La tienda también puede comunicar información cuando exista una obligación legal aplicable.</p>
      </> },
      { id: "navegador", title: "6. Cookies y datos del navegador", content: <>
        <p>Utilizamos cookies de sesión y almacenamiento del navegador para mantener el acceso, recordar el carrito y los favoritos y conservar temporalmente una consulta mientras inicias sesión. Los servicios de seguridad y contenidos externos pueden utilizar sus propias cookies o identificadores al cargarse.</p>
        <p>Puedes administrar las cookies y el almacenamiento desde tu navegador. Borrarlos puede cerrar la sesión o eliminar el carrito y los favoritos guardados en ese dispositivo. Esto no elimina los pedidos o el perfil que conserva la tienda.</p>
      </> },
      { id: "conservacion", title: "7. Conservación y seguridad", content: <>
        <p>Los datos de cuenta se conservan mientras mantengas la cuenta y hasta que se atienda una solicitud de eliminación, con las excepciones legales que correspondan. Los registros de pedidos, pagos y atención se conservan mientras sean necesarios para completar la operación, atender reclamaciones o cumplir obligaciones legales.</p>
        <p>La eliminación se gestiona mediante solicitud; borrar los datos del navegador o desconectar Google no elimina por sí solo los registros de la tienda. Al atender una solicitud se evalúa qué información puede eliminarse y qué registros deben conservarse, y se informa el resultado.</p>
        <p>El acceso administrativo requiere autorización y verificación en dos pasos. Los permisos se comprueban en el servidor y los servicios de autenticación gestionan las credenciales de acceso. Por tu parte, protege tu cuenta y comunícanos cualquier actividad que no reconozcas.</p>
      </> },
      { id: "derechos", title: "8. Tus derechos y solicitudes", content: <>
        <p>Puedes solicitar acceso, rectificación, actualización, eliminación, oposición, limitación o portabilidad de tus datos, y retirar el consentimiento cuando sea la base del tratamiento, en los casos previstos por la normativa ecuatoriana.</p>
        <p>Escribe a <a href={`mailto:${businessConfig.email}`}>{businessConfig.email}</a> e indica la solicitud y el correo asociado a la cuenta. Verificaremos tu identidad de forma proporcional antes de facilitar o modificar información. No envíes contraseñas ni códigos de acceso.</p>
        <p>Si consideras que tu solicitud no ha sido atendida adecuadamente, puedes acudir a la <a href="https://spdp.gob.ec/" target="_blank" rel="noreferrer">Superintendencia de Protección de Datos Personales del Ecuador</a>.</p>
      </> },
      { id: "cambios", title: "9. Actualizaciones", content: <>
        <p>Esta página identifica su versión en la parte superior. Si cambia el uso de tus datos, actualizaremos la información y comunicaremos los cambios o solicitaremos la autorización que corresponda antes de aplicar nuevas finalidades.</p>
      </> },
    ]} />;
}
