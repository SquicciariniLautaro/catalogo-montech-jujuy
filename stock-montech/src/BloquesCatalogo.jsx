// Partes del catalogo publico que escribe el dueno desde el panel (ver infoCatalogo.js)

const IconoWhatsApp = ({ className }) => (
  <img src="/logo-whatsapp.png" alt="" className={className} onError={(e) => { e.target.style.display = 'none'; }} />
);

// Texto destacado debajo del logo: ofertas, regalos o algo para recalcar
export function AvisoCatalogo({ texto }) {
  if (!texto) return null;
  return (
    <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-center text-xs md:text-sm font-bold text-amber-900 whitespace-pre-line leading-snug">
      {texto}
    </div>
  );
}

// Grupos de WhatsApp y recuadros de informacion, al final del catalogo
export function InfoAlPie({ bloques, grupos }) {
  if (bloques.length === 0 && grupos.length === 0) return null;
  return (
    <div className="mt-4 space-y-3">
      {grupos.length > 0 && (
        <div className="rounded-2xl border border-green-200 bg-green-50 p-3 md:p-4 text-center">
          <p className="flex items-center justify-center gap-1.5 text-sm md:text-base font-extrabold text-gray-900">
            <IconoWhatsApp className="w-4 h-4 md:w-5 md:h-5 object-contain" />
            Sumate a nuestros grupos de WhatsApp
          </p>
          <p className="text-[11px] md:text-xs font-medium text-gray-600 mt-0.5">Enterate primero de los ingresos y las ofertas</p>
          <div className="mt-2.5 flex flex-wrap justify-center gap-2">
            {grupos.map((g) => (
              <a
                key={g.link}
                href={g.link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 bg-[#25D366] text-white rounded-lg px-3 py-2 text-xs md:text-sm font-bold shadow-sm hover:bg-[#1ebe5b] transition"
              >
                {/^grupo\b/i.test(g.nombre) ? 'Unirme al ' + g.nombre : g.nombre}
              </a>
            ))}
          </div>
        </div>
      )}

      {bloques.length > 0 && (
        <div className={'grid gap-2 ' + (bloques.length > 1 ? 'md:grid-cols-2' : '')}>
          {bloques.map((b, i) => (
            <div key={i} className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5">
              {b.titulo && <p className="text-[11px] md:text-xs font-extrabold uppercase tracking-wider text-gray-900">{b.titulo}</p>}
              {b.texto && <p className="text-xs md:text-sm text-gray-600 mt-0.5 whitespace-pre-line leading-snug">{b.texto}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
