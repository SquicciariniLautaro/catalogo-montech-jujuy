// Informacion que el dueno escribe desde el panel (pestana Catalogo) y se muestra en el catalogo
// publico: un aviso destacado arriba (ofertas, regalos, algo para recalcar), recuadros de
// informacion abajo (ubicacion, garantia...) y los grupos de WhatsApp para que la gente se sume.
// Se guarda en la tabla catalogo_info (sql/catalogo-info.sql), una sola fila con id = 1.
// Mientras esa tabla no exista (o no tenga la fila) se usan los textos de INFO_INICIAL.

export const LIMITE_AVISO = 300;
export const LIMITE_TITULO = 40;
export const LIMITE_TEXTO = 400;
export const LIMITE_NOMBRE_GRUPO = 30;
export const MAXIMO_BLOQUES = 6;
export const MAXIMO_GRUPOS = 6;

export const INFO_INICIAL = {
  aviso: 'Sumate a nuestros grupos de WhatsApp y enterate primero de los ingresos y las ofertas.',
  bloques: [
    { titulo: 'Ubicación', texto: 'Estamos en Jujuy. Escribinos por WhatsApp y coordinamos la entrega o el retiro.' },
    { titulo: 'Garantía', texto: 'Todos los equipos se entregan revisados y probados. Consultanos la garantía de cada equipo antes de comprar.' },
    { titulo: 'Permutas', texto: 'Tomamos tu equipo usado como parte de pago. Mandanos modelo, capacidad y batería y te cotizamos.' },
  ],
  grupos: [
    { nombre: 'Grupo 1', link: 'https://chat.whatsapp.com/Ei3Bbxt0DXJE4ClVwCccQ4?s=cl&p=i&iam=2' },
    { nombre: 'Grupo 2', link: 'https://chat.whatsapp.com/F68H1RMY2541mxfnmF92Il?s=cl&p=i&iam=2' },
    { nombre: 'Grupo 3', link: 'https://chat.whatsapp.com/CGM1LkOe2ayLeBywKofimD?s=cl&p=i&iam=2' },
  ],
};

const texto = (v, limite) => String(v === null || v === undefined ? '' : v).trim().slice(0, limite);

// Solo enlaces https (asi nadie puede meter un "javascript:" en el boton). Acepta el link pegado
// sin el https:// adelante. Devuelve '' si no es un enlace valido.
export function linkValido(v) {
  let t = String(v || '').trim();
  if (!t) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
  try {
    const url = new URL(t);
    return url.protocol === 'https:' && url.hostname.includes('.') ? url.href : '';
  } catch {
    return '';
  }
}

const bloquesLimpios = (lista) =>
  (Array.isArray(lista) ? lista : [])
    .map((b) => ({ titulo: texto(b && b.titulo, LIMITE_TITULO), texto: texto(b && b.texto, LIMITE_TEXTO) }))
    .filter((b) => b.titulo || b.texto)
    .slice(0, MAXIMO_BLOQUES);

const gruposLimpios = (lista) =>
  (Array.isArray(lista) ? lista : [])
    .map((g, i) => ({ nombre: texto(g && g.nombre, LIMITE_NOMBRE_GRUPO) || 'Grupo ' + (i + 1), link: linkValido(g && g.link) }))
    .filter((g) => g.link)
    .slice(0, MAXIMO_GRUPOS);

// Fila de la base -> lo que se muestra. Sin fila se usan los textos iniciales; una columna vacia
// (null) tambien usa el inicial, pero una lista guardada vacia queda vacia (el dueno la borro).
export function leerInfoCatalogo(fila) {
  if (!fila) return leerInfoCatalogo(INFO_INICIAL);
  return {
    aviso: fila.aviso === null || fila.aviso === undefined ? INFO_INICIAL.aviso : texto(fila.aviso, LIMITE_AVISO),
    bloques: bloquesLimpios(fila.bloques === null || fila.bloques === undefined ? INFO_INICIAL.bloques : fila.bloques),
    grupos: gruposLimpios(fila.grupos === null || fila.grupos === undefined ? INFO_INICIAL.grupos : fila.grupos),
  };
}

// Problemas que impiden guardar lo escrito en el panel (lista vacia = se puede guardar)
export function problemasInfo({ grupos }) {
  const problemas = [];
  grupos.forEach((g, i) => {
    const vacio = !String(g.link || '').trim();
    if (vacio && !String(g.nombre || '').trim()) return; // fila sin usar: se descarta al guardar
    if (vacio) problemas.push('Falta el link del ' + (String(g.nombre || '').trim() || 'grupo ' + (i + 1)));
    else if (!linkValido(g.link)) problemas.push('El link del ' + (String(g.nombre || '').trim() || 'grupo ' + (i + 1)) + ' no es valido');
  });
  return problemas;
}

// Lo escrito en el panel -> fila para guardar en catalogo_info
export const filaParaGuardar = (info) => ({
  id: 1,
  aviso: texto(info.aviso, LIMITE_AVISO),
  bloques: bloquesLimpios(info.bloques),
  grupos: gruposLimpios(info.grupos),
});
