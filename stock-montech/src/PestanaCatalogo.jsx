// Pestana Catalogo del panel: el dueno escribe el aviso destacado, los recuadros de informacion
// (ubicacion, garantia...) y los grupos de WhatsApp que se ven en el catalogo publico.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from './supabase';
import {
  leerInfoCatalogo, filaParaGuardar, problemasInfo, linkValido,
  LIMITE_AVISO, LIMITE_TITULO, LIMITE_TEXTO, LIMITE_NOMBRE_GRUPO, MAXIMO_BLOQUES, MAXIMO_GRUPOS,
} from './infoCatalogo';
import { AvisoCatalogo, GruposWhatsApp, InfoAlPie } from './BloquesCatalogo';

const claseInput = 'border border-gray-300 p-2 rounded-lg w-full min-w-0 bg-gray-50 focus:bg-white outline-none text-base md:text-sm';
const claseBotonChico = 'text-xs font-bold px-2 py-1.5 rounded-md hover:bg-gray-100 disabled:opacity-30';

const huella = (info) => JSON.stringify(filaParaGuardar(info));

export default function PestanaCatalogo({ conBloqueo, guardando }) {
  const [info, setInfo] = useState(null); // { aviso, bloques: [{ titulo, texto }], grupos: [{ nombre, link }] }
  const [guardado, setGuardado] = useState('');
  const [faltaTabla, setFaltaTabla] = useState(false);

  const cargar = (fila) => {
    const leida = leerInfoCatalogo(fila);
    setInfo(leida);
    setGuardado(huella(leida));
  };

  useEffect(() => {
    supabase
      .from('catalogo_info')
      .select('*')
      .eq('id', 1)
      .then(({ data, error }) => {
        setFaltaTabla(Boolean(error));
        cargar(error ? null : (data || [])[0]);
      });
  }, []);

  if (!info) return <p className="text-center p-8 text-gray-500">Cargando...</p>;

  const hayCambios = huella(info) !== guardado;
  const problemas = problemasInfo(info);
  const vistaPrevia = leerInfoCatalogo(filaParaGuardar(info));

  const cambiarLista = (lista, i, cambios) => setInfo({ ...info, [lista]: info[lista].map((x, j) => (j === i ? { ...x, ...cambios } : x)) });
  const quitar = (lista, i) => setInfo({ ...info, [lista]: info[lista].filter((_, j) => j !== i) });
  const mover = (lista, i, paso) => {
    const nueva = [...info[lista]];
    [nueva[i], nueva[i + paso]] = [nueva[i + paso], nueva[i]];
    setInfo({ ...info, [lista]: nueva });
  };

  async function guardar() {
    if (problemas.length > 0) {
      toast.error(problemas.join('. '));
      return;
    }
    const fila = filaParaGuardar(info);
    const { error } = await supabase.from('catalogo_info').upsert(fila, { onConflict: 'id' });
    if (error) {
      toast.error('No se pudo guardar: ' + error.message);
      return;
    }
    cargar(fila);
    toast.success('Guardado: ya se ve en el catalogo');
  }

  const botonesOrden = (lista, i) => (
    <span className="flex gap-0.5 shrink-0">
      <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(lista, i, -1)} className={claseBotonChico + ' text-gray-700'}>
        ▲
      </button>
      <button type="button" aria-label="Bajar" disabled={i === info[lista].length - 1} onClick={() => mover(lista, i, 1)} className={claseBotonChico + ' text-gray-700'}>
        ▼
      </button>
      <button type="button" onClick={() => quitar(lista, i)} className={claseBotonChico + ' text-red-500'}>
        Quitar
      </button>
    </span>
  );

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-200 space-y-5 max-w-2xl">
        <div>
          <h2 className="text-lg font-black text-gray-900">Informacion del catalogo</h2>
          <p className="text-xs font-medium text-gray-500">
            Lo que escribas aca se ve en el catalogo publico: el aviso y los grupos de WhatsApp arriba, debajo del logo, y los
            recuadros al final. Cambialo cuando quieras y toca Guardar.
          </p>
        </div>

        {faltaTabla && (
          <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
            Falta actualizar la base de datos (correr sql/catalogo-info.sql). Mientras tanto el catalogo muestra estos textos iniciales y
            los cambios no se pueden guardar.
          </p>
        )}

        {/* AVISO DESTACADO */}
        <div>
          <label className="text-xs font-bold text-gray-600 block mb-1" htmlFor="aviso-catalogo">
            Aviso destacado (ofertas, regalos, algo para recalcar)
          </label>
          <textarea
            id="aviso-catalogo"
            rows={3}
            maxLength={LIMITE_AVISO}
            value={info.aviso}
            onChange={(e) => setInfo({ ...info, aviso: e.target.value })}
            placeholder="Ej: Esta semana, funda y templado de regalo con tu iPhone"
            className={claseInput}
          />
          <p className="text-[11px] font-medium text-gray-400 mt-0.5">Vacio = no se muestra. {info.aviso.length}/{LIMITE_AVISO}</p>
        </div>

        {/* GRUPOS DE WHATSAPP */}
        <div>
          <p className="text-xs font-bold text-gray-600 mb-1">Grupos de WhatsApp</p>
          <ul className="space-y-2">
            {info.grupos.map((g, i) => {
              const malo = String(g.link || '').trim() !== '' && !linkValido(g.link);
              return (
                <li key={i} className="bg-gray-50 border border-gray-200 rounded-lg p-2 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={LIMITE_NOMBRE_GRUPO}
                      value={g.nombre}
                      onChange={(e) => cambiarLista('grupos', i, { nombre: e.target.value })}
                      placeholder={'Grupo ' + (i + 1)}
                      aria-label={'Nombre del grupo ' + (i + 1)}
                      className={claseInput + ' font-bold'}
                    />
                    {botonesOrden('grupos', i)}
                  </div>
                  <input
                    type="url"
                    inputMode="url"
                    value={g.link}
                    onChange={(e) => cambiarLista('grupos', i, { link: e.target.value })}
                    placeholder="https://chat.whatsapp.com/..."
                    aria-label={'Link del grupo ' + (i + 1)}
                    className={claseInput + (malo ? ' border-red-400 bg-red-50' : '')}
                  />
                  {malo && <p className="text-[11px] font-bold text-red-600">Ese link no es valido: pegá el link de invitación del grupo.</p>}
                </li>
              );
            })}
          </ul>
          {info.grupos.length < MAXIMO_GRUPOS && (
            <button
              type="button"
              onClick={() => setInfo({ ...info, grupos: [...info.grupos, { nombre: 'Grupo ' + (info.grupos.length + 1), link: '' }] })}
              className="mt-2 text-xs font-bold text-blue-600 hover:underline py-1"
            >
              + Agregar grupo
            </button>
          )}
          <p className="text-[11px] font-medium text-gray-400">
            En WhatsApp: entrá al grupo, tocá el nombre, "Invitar al grupo mediante enlace" y copiá el link.
          </p>
        </div>

        {/* RECUADROS DE INFORMACION */}
        <div>
          <p className="text-xs font-bold text-gray-600 mb-1">Recuadros de informacion (ubicacion, garantia, horarios...)</p>
          <ul className="space-y-2">
            {info.bloques.map((b, i) => (
              <li key={i} className="bg-gray-50 border border-gray-200 rounded-lg p-2 space-y-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={LIMITE_TITULO}
                    value={b.titulo}
                    onChange={(e) => cambiarLista('bloques', i, { titulo: e.target.value })}
                    placeholder="Titulo (ej: Ubicación)"
                    aria-label={'Titulo del recuadro ' + (i + 1)}
                    className={claseInput + ' font-bold'}
                  />
                  {botonesOrden('bloques', i)}
                </div>
                <textarea
                  rows={3}
                  maxLength={LIMITE_TEXTO}
                  value={b.texto}
                  onChange={(e) => cambiarLista('bloques', i, { texto: e.target.value })}
                  placeholder="Texto"
                  aria-label={'Texto del recuadro ' + (i + 1)}
                  className={claseInput}
                />
              </li>
            ))}
          </ul>
          {info.bloques.length < MAXIMO_BLOQUES && (
            <button
              type="button"
              onClick={() => setInfo({ ...info, bloques: [...info.bloques, { titulo: '', texto: '' }] })}
              className="mt-2 text-xs font-bold text-blue-600 hover:underline py-1"
            >
              + Agregar recuadro
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={conBloqueo(guardar)}
            disabled={guardando || faltaTabla || !hayCambios}
            className="flex-1 md:flex-none bg-gray-900 text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-gray-800 transition disabled:opacity-40"
          >
            {hayCambios ? 'Guardar cambios' : 'Todo guardado'}
          </button>
          {hayCambios && (
            <button
              type="button"
              onClick={() => setInfo(JSON.parse(guardado))}
              className="flex-1 md:flex-none bg-white border border-gray-300 text-gray-800 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-gray-50 transition"
            >
              Descartar cambios
            </button>
          )}
        </div>
      </div>

      <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-200 max-w-2xl">
        <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-2">Asi se ve en el catalogo</p>
        <AvisoCatalogo texto={vistaPrevia.aviso} />
        <GruposWhatsApp grupos={vistaPrevia.grupos} />
        <p className="text-center text-[11px] text-gray-400 border border-dashed border-gray-300 rounded-lg py-3">(lista de equipos)</p>
        <InfoAlPie bloques={vistaPrevia.bloques} />
      </div>
    </div>
  );
}
