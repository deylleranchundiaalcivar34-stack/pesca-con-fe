# Correos de autenticación

La plantilla `confirmacion-cuenta.html` contiene el correo de confirmación de Pesca Con Fe, en español y con los colores de la tienda.

`recuperacion-contrasena.html` usa el mismo diseño para restablecer una contraseña. Su asunto es `Restablece tu contraseña de Pesca Con Fe` y su botón dice `Crear nueva contraseña`. En el panel corresponde a **Reset password**, una plantilla distinta de **Confirm signup**.

Incluye el logo oficial en PNG y una onda decorativa en GIF. La animación dura 3,84 segundos en total y termina sola; ningún texto ni enlace depende del movimiento. Los clientes que no reproducen GIF muestran una imagen estática.

- Remitente: `Pesca Con Fe <no-responder@pescaconfe.com>`.
- Asunto: `Confirma tu cuenta en Pesca Con Fe`.
- Botón: `Confirmar mi cuenta`.
- Contacto de ayuda: `pescaconfe@gmail.com`.

## Cambiar el texto o el diseño

Edita el HTML de esta carpeta. Puedes cambiar el título, los párrafos, el texto del botón y los colores. Conserva `{{ .ConfirmationURL }}` tanto en el enlace del botón como en el enlace alternativo: Supabase lo reemplaza por el enlace real de cada registro.

Para aplicar la plantilla en el servicio, entra en las [plantillas de correo del proyecto](https://supabase.com/dashboard/project/pdfypkworycuumufcdno/auth/templates), abre **Confirm signup**, actualiza el asunto y el contenido HTML, y guarda. También se puede actualizar mediante la API de administración. Editar el archivo local por sí solo no cambia la plantilla alojada en Supabase.

La dirección del remitente se configura aparte, en [SMTP](https://supabase.com/dashboard/project/pdfypkworycuumufcdno/auth/smtp). Las credenciales de Resend se guardan como secretos; no forman parte de esta plantilla.

## Logo y animación

Los archivos se conservan en `public/images/correos/`. El logo se obtiene del logo oficial que ya usa la tienda, sin cambiar su dibujo. `preparar-recursos.py` permite volver a convertirlo a PNG y generar la onda; solo esta preparación opcional requiere Python y Pillow.

`recursos.json` registra las direcciones HTTPS de las dos imágenes alojadas para el correo. La plantilla usa esas direcciones públicas para que las imágenes estén disponibles sin publicar los cambios de la web en Vercel. Los archivos no contienen datos de clientes.

Para cambiar una imagen, publica el recurso actualizado y reemplaza su `src` en el HTML. Mantén el texto alternativo del logo y el `alt` vacío de la onda decorativa. Si retiras la onda, el resto del correo funciona igual.

## Comprobación

La configuración guardada en Supabase debe coincidir con este archivo. Después, prueba el registro desde la aplicación y confirma el correo recibido para comprobar el recorrido completo. Una muestra enviada directamente por Resend permite revisar el diseño y la entrega, pero no comprueba el registro ni el enlace de confirmación de Supabase.

Para recuperar una contraseña: solicita el enlace en `/recuperar-contrasena`, ábrelo en el mismo navegador donde lo pediste y define la nueva contraseña en `/restablecer-contrasena`. El cliente usa PKCE y necesita la verificación guardada en ese navegador. Si el enlace caduca, ya se utilizó o se abre en otro navegador, solicita uno nuevo. Después del cambio se cierra la sesión y se vuelve a `/login?passwordReset=1`.

No se muestra si un correo está registrado: la solicitud presenta un mensaje general para proteger la privacidad de las cuentas. Las contraseñas deben coincidir y cumplir la misma regla de seguridad del registro.
