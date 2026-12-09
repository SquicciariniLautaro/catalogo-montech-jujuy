// Pestanita "Gastos fijos" de la pestana Balance: se cargan una vez (alquiler, internet, sueldo...)
// y el dia que les toca se descuentan solos del balance (ver gastosFijos.js).
import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from './supabase';
import { hoyArgentina } from './servicio';
import { montoConPuntos, MEDIOS, LIMITE_DESCRIPCION } from './balance';
import { DIAS_SEMANA, errorDeTabla, fechasDelGasto, filaDeGastoFijo, montoPorMes, sumarDias, textoFrecuencia } from './gastosFijos';
import { claseBotonBorrar, claseBotonEditar, claseBotonNo } from './estilosBalance';

const pesos = (n) => '$ ' + Math.round(Number(n) || 0).toLocaleString('es-AR');
const fechaCorta = (dia) => Number(dia.slice(8, 10)) + '/' + Number(dia.slice(5, 7));
const claseInput = 'border border-gray-300 p-2 rounded-lg w-full min-w-0 bg-gray-50 focus:bg-white outline-none text-base md:text-sm';
const formVacio = () => ({ id: null, descripcion: '', monto: '', frecuencia: 'mensual', dia: '10', desde: hoyArgentina(), medio: '' });

// Proximo dia en que toca un gasto fijo (despues de lo ya anotado)
const proximaFecha = (g, hoy) => {
  const desde = g.ultimo_generado && g.ultimo_generado >= hoy ? sumarDias(g.ultimo_generado, 1) : hoy;
  return fechasDelGasto(g, desde, sumarDias(desde, 62))[0] || null;
};

// selector: los botones Gasto | Ingreso | Gasto fijo de la pestana Balance
export default function GastosFijos({ fijos, conBloqueo, guardando, alCambiar, selector }) {
  const [form, setForm] = useState(formVacio);
  const refFormulario = useRef(null);
  const [borrando, setBorrando] = useState(null);
  const hoy = hoyArgentina();
  const editando = form.id !== null;
  const activos = fijos.filter((g) => g.activo);
  const totalPorMes = activos.reduce((acc, g) => acc + montoPorMes(g), 0);
  const haySemanales = activos.some((g) => g.frecuencia === 'semanal');

  async function guardar() {
    const { fila, error } = filaDeGastoFijo(form);
    if (error) {
      toast.error(error);
      return;
    }
    const resultado = editando
      ? await supabase.from('gastos_fijos').update(fila).eq('id', form.id)
      : await supabase.from('gastos_fijos').insert([{ ...fila, activo: true }]);
    if (resultado.error) {
      toast.error(errorDeTabla(resultado.error), { duration: 6000 });
      return;
    }
    toast.success(editando ? 'Gasto fijo actualizado' : 'Gasto fijo agregado: se descuenta solo cuando le toque');
    setForm(formVacio());
    await alCambiar();
  }

  // Al pausarlo deja de descontarse. Al reanudarlo sigue desde hoy: no descuenta lo que paso mientras estuvo pausado.
  async function pausar(g) {
    const cambios = g.activo ? { activo: false } : { activo: true, ultimo_generado: sumarDias(hoy, -1) };
    const { error } = await supabase.from('gastos_fijos').update(cambios).eq('id', g.id);
    if (error) {
      toast.error(errorDeTabla(error), { duration: 6000 });
      return;
    }
    toast.success(g.activo ? 'Pausado: no se descuenta hasta que lo reanudes' : 'Reanudado');
    await alCambiar();
  }

  async function borrar(g) {
    const { error } = await supabase.from('gastos_fijos').delete().eq('id', g.id);
    if (error) {
      toast.error('No se pudo borrar: ' + error.message);
      return;
    }
    setBorrando(null);
    if (form.id === g.id) setForm(formVacio());
    toast.success('Gasto fijo borrado. Lo que ya se descontó queda en el historial.');
    await alCambiar();
  }

  const editar = (g) => {
    setBorrando(null);
    setForm({
      id: g.id, descripcion: g.descripcion, monto: montoConPuntos(String(g.monto).replace('.', ',')), frecuencia: g.frecuencia,
      dia: String(g.dia), desde: g.desde || hoy, medio: g.medio || '',
    });
    refFormulario.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const claseFrecuencia = (f) =>
    'flex-1 py-2 rounded-lg text-sm font-bold border transition ' +
    (form.frecuencia === f ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50');

  return (
    <div className="grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] gap-4 items-start">
      {/* CARGAR UN GASTO FIJO */}
      <div ref={refFormulario} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200 space-y-3 md:sticky md:top-4 scroll-mt-4">
        {selector}
        <div>
          <p className="text-sm font-black text-gray-900">{editando ? 'Editar gasto fijo' : 'Agregar gasto fijo'}</p>
          <p className="text-[11px] font-medium text-gray-500">Se carga una vez y se descuenta solo el día que le toca.</p>
        </div>
        <label className="block">
          <span className="text-xs font-bold text-gray-600">Qué es</span>
          <input
            value={form.descripcion}
            maxLength={LIMITE_DESCRIPCION}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            placeholder="Ej: Alquiler, Internet, Sueldo"
            className={claseInput}
          />
        </label>
        <label className="block">
          <span className="text-xs font-bold text-gray-600">Monto (ARS)</span>
          <input
            inputMode="decimal"
            value={form.monto}
            onChange={(e) => setForm({ ...form, monto: montoConPuntos(e.target.value) })}
            placeholder="Ej: 500.000"
            className={claseInput + ' font-bold'}
          />
        </label>
        <div>
          <span className="text-xs font-bold text-gray-600 block mb-1">Cada cuánto</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm({ ...form, frecuencia: 'mensual', dia: '10' })} className={claseFrecuencia('mensual')}>
              Todos los meses
            </button>
            <button type="button" onClick={() => setForm({ ...form, frecuencia: 'semanal', dia: '1' })} className={claseFrecuencia('semanal')}>
              Todas las semanas
            </button>
          </div>
        </div>
        <label className="block">
          <span className="text-xs font-bold text-gray-600">{form.frecuencia === 'mensual' ? 'Qué día del mes' : 'Qué día de la semana'}</span>
          <select value={form.dia} onChange={(e) => setForm({ ...form, dia: e.target.value })} className={claseInput + ' cursor-pointer'}>
            {form.frecuencia === 'mensual'
              ? Array.from({ length: 31 }, (_, i) => (
                  <option key={i + 1} value={String(i + 1)}>
                    {i + 1}
                    {i + 1 > 28 ? ' (o el último día del mes)' : ''}
                  </option>
                ))
              : DIAS_SEMANA.map((d, i) => (
                  <option key={d} value={String(i)}>{d}</option>
                ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-bold text-gray-600">Se descuenta desde</span>
          <input type="date" value={form.desde} onChange={(e) => setForm({ ...form, desde: e.target.value })} className={claseInput} />
          <span className="block text-[11px] font-medium text-gray-400 mt-0.5">
            Si el de este mes ya lo pagaste y lo cargaste a mano, dejá la fecha de hoy.
          </span>
        </label>
        <label className="block">
          <span className="text-xs font-bold text-gray-600">
            Cómo <span className="font-medium text-gray-400">(opcional)</span>
          </span>
          <select value={form.medio} onChange={(e) => setForm({ ...form, medio: e.target.value })} className={claseInput + ' cursor-pointer'}>
            <option value="">-</option>
            {MEDIOS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          {editando && (
            <button
              type="button"
              onClick={() => setForm(formVacio())}
              className="flex-1 bg-white text-gray-700 border border-gray-300 py-2.5 rounded-lg font-bold text-sm hover:bg-gray-50 transition"
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            disabled={guardando}
            onClick={conBloqueo(guardar)}
            className="flex-1 bg-amber-500 hover:bg-amber-600 text-white py-2.5 rounded-lg font-bold shadow-sm transition text-sm disabled:opacity-60"
          >
            {editando ? 'Guardar cambios' : 'Agregar gasto fijo'}
          </button>
        </div>
        {editando && (
          <p className="text-[11px] font-medium text-gray-500">
            El cambio vale para lo que viene. Lo que ya se descontó queda como está (se edita en el historial).
          </p>
        )}
      </div>

      {/* LISTA */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <p className="text-sm font-black text-gray-900">Tus gastos fijos</p>
          {activos.length > 0 && (
            <p className="text-xs font-semibold text-gray-500">
              Todos los meses pagás {haySemanales ? 'unos ' : ''}
              <span className="font-black text-red-600">{pesos(totalPorMes)}</span> en gastos fijos.
            </p>
          )}
        </div>
        {fijos.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">
            Todavía no cargaste gastos fijos. Agregá el alquiler, internet, el sueldo o el pago de la página y se descuentan solos cada mes.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {fijos.map((g) => {
              const proxima = g.activo ? proximaFecha(g, hoy) : null;
              return (
                <li key={g.id} className={'px-4 py-3 flex items-start gap-3' + (g.activo ? '' : ' opacity-60')}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-800 break-words">
                      {g.descripcion}
                      {!g.activo && (
                        <span className="ml-2 px-1.5 py-0.5 rounded border border-gray-300 bg-gray-50 text-[10px] font-bold text-gray-500 uppercase">
                          Pausado
                        </span>
                      )}
                    </span>
                    <span className="block text-[11px] font-medium text-gray-500">
                      {textoFrecuencia(g)}
                      {g.medio ? ' - ' + g.medio : ''}
                    </span>
                    {proxima && (
                      <span className="block text-[11px] font-semibold text-gray-700">
                        Próximo: {proxima === hoy ? 'hoy' : DIAS_SEMANA[new Date(proxima + 'T12:00:00Z').getUTCDay()].toLowerCase() + ' ' + fechaCorta(proxima)}
                      </span>
                    )}
                    <span className="flex flex-wrap items-center gap-2 mt-1.5">
                      {borrando === g.id ? (
                        <>
                          <span className="text-xs font-bold text-gray-700">¿Borrar este gasto fijo?</span>
                          <button type="button" disabled={guardando} onClick={conBloqueo(() => borrar(g))} className={claseBotonBorrar}>
                            Sí, borrar
                          </button>
                          <button type="button" onClick={() => setBorrando(null)} className={claseBotonNo}>
                            No
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => editar(g)} className={claseBotonEditar}>
                            ✏️ Editar
                          </button>
                          <button type="button" disabled={guardando} onClick={conBloqueo(() => pausar(g))} className={claseBotonNo}>
                            {g.activo ? '⏸ Pausar' : '▶ Reanudar'}
                          </button>
                          <button type="button" onClick={() => setBorrando(g.id)} className={claseBotonBorrar}>
                            🗑️ Borrar
                          </button>
                        </>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-black text-red-600 whitespace-nowrap">- {pesos(g.monto)}</span>
                    <span className="block text-[10px] font-semibold text-gray-400">{g.frecuencia === 'semanal' ? 'por semana' : 'por mes'}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
