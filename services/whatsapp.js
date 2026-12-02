// Envío por WhatsApp Cloud API (Meta). Con WHATSAPP_ENABLED=false solo registra en consola.
function toE164(raw) {
  let d = String(raw).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && d.startsWith("9"))
    d = (process.env.WHATSAPP_DEFAULT_COUNTRY || "51") + d;
  return d;
}

// Devuelve 'enviado' | 'simulado' | 'error'
async function sendWelcome({ nombre, telefono }) {
  const base = (process.env.PUBLIC_URL || "").replace(/\/$/, "");
  const link = `${base}/app.html#/registro`;
  // La plantilla tiene encabezado de IMAGEN: Meta descarga la imagen desde esta URL pública (PNG/JPG, máx. 5 MB).
  // Por defecto usa una imagen de public/Images; puedes cambiarla con WHATSAPP_HEADER_IMAGE_URL.
  const headerImage =
    process.env.WHATSAPP_HEADER_IMAGE_URL || `${base}/Images/Vista-General.png`;
  const to = toE164(telefono);
  if (process.env.WHATSAPP_ENABLED !== "true") {
    console.log(
      `[WhatsApp simulado] a +${to}: Hola ${nombre.split(" ")[0]}, crea tu cuenta de SafeAlert aquí: ${link}`,
    );
    return "simulado";
  }
  const {
    WHATSAPP_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_TEMPLATE_NAME,
    WHATSAPP_TEMPLATE_LANG = "es",
    WHATSAPP_API_VERSION = "v21.0",
  } = process.env;
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID || !WHATSAPP_TEMPLATE_NAME) {
    console.error("[WhatsApp] Faltan variables WHATSAPP_* en .env");
    return "error";
  }
  if (!/^https:\/\//.test(headerImage)) {
    console.error(
      "[WhatsApp] La imagen del encabezado debe ser una URL https pública. Revisa PUBLIC_URL o WHATSAPP_HEADER_IMAGE_URL (ahora: " +
        headerImage +
        ")",
    );
    return "error";
  }
  try {
    const res = await fetch(
      `https://graph.facebook.com/${WHATSAPP_API_VERSION}/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${WHATSAPP_TOKEN}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: WHATSAPP_TEMPLATE_NAME,
            language: { code: WHATSAPP_TEMPLATE_LANG },
            components: [
              {
                type: "header",
                parameters: [{ type: "image", image: { link: headerImage } }],
              },
              {
                type: "body",
                parameters: [
                  { type: "text", text: nombre.split(" ")[0] },
                  { type: "text", text: link },
                ],
              },
            ],
          },
        }),
      },
    );
    if (!res.ok) {
      console.error("[WhatsApp] Error", res.status, await res.text());
      return "error";
    }
    return "enviado";
  } catch (e) {
    console.error("[WhatsApp] Fallo de red:", e.message);
    return "error";
  }
}

module.exports = { sendWelcome, toE164 };
