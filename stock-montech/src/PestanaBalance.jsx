// Pestana Balance del panel: arriba Ingreso, Gastos y Balance del mes; abajo un formulario para
// cargar la plata que sale (o algun ingreso fuera de las ventas) y el historial por dia.
// La plata que entra por ventas se suma sola (es la misma de la pestana Ventas), y los gastos fijos
// (pestanita "Gastos fijos") se anotan solos el dia que les toca.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from './supabase';
import { hoyArgentina } from './servicio';
import {
  armarBalance, filtrarHistorial, filaDeFormulario, leerMovimiento, mesesDelBalance, montoConPuntos,
  MEDIOS, LIMITE_DESCRIPCION, TODOS,
} from './balance';
import { errorDeTabla, fijosDelMes, gastosParaAnotar, leerGastoFijo } from './gastosFijos';
import GastosFijos from './GastosFijos';
import { claseBotonBorrar, claseBotonEditar, claseBotonNo } from './estilosBalance';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const nombreMes = (aaaaMm) => MESES[Number(aaaaMm.slice(5, 7)) - 1] + ' ' + aaaaMm.slice(0, 4);
const pesos = (n) => '$ ' + Math.round(Number(n) || 0).toLocaleString('es-AR');
const conSigno = (n) => (n < 0 ? '- ' : '') + pesos(Math.abs(n));
// 'AAAA-MM-DD' -> dia de la semana y fecha, sin pasar por el huso horario
const textoDia = (dia) => {
  const [a, m, d] = dia.split('-').map(Number);
  return { numero: String(d).padStart(2, '0'), semana: DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()], fecha: d + '/' + m + '/' + a };
};

const claseInput = 'border border-gray-300 p-2 rounded-lg w-full min-w-0 bg-gray-50 focus:bg-white outline-none text-base md:text-sm';
const formVacio = () => ({ id: null, tipo: 'gasto', monto: '', fecha: hoyArgentina(), descripcion: '', medio: '' });

// ventas: movimientos de la pestana Ventas. alVerVentas(dia): abre la pestana Ventas en ese dia.
export default function PestanaBalance({ ventas, conBloqueo, guardando, alVerVentas }) {
  const [manuales, setManuales] = useState(null); // null = cargando
  const [fijos, setFijos] = useState([]); // gastos fijos (tabla gastos_fijos)
  const [vista, setVista] = useState('movimientos'); // 'movimientos' (gasto o ingreso) o 'fijos'
  const refFormulario = useRef(null);
  const [faltaTabla, setFaltaTabla] = useState(false);
  const [mes, setMes] = useState(() => hoyArgentina().slice(0, 7));
  const [filtro, setFiltro] = useState(TODOS); // pestanitas del historial: TODOS, 'ingreso', 'gasto'
  const [form, setForm] = useState(formVacio);
  const [borrando, setBorrando] = useState(null); // id del movimiento que pide confirmar el borrado

  // Lee los gastos fijos, anota los que ya les toco (y no se anotaron) y lee los movimientos.
  // Si dos celulares anotan a la vez, la base no deja repetir el mismo gasto fijo el mismo dia.
  async function leer() {
    const hoy = hoyArgentina();
    const leidos = await supabase.from('gastos_fijos').select('*').order('id');
    let listaFijos = leidos.error ? [] : (leidos.data || []).map(leerGastoFijo);
    const { filas, hastaDia } = gastosParaAnotar(listaFijos, hoy);
    // Devuelve solo las filas que se anotaron recien (las repetidas se ignoran)
    const anotados =
      filas.length > 0
        ? await supabase.from('movimientos_caja').upsert(filas, { onConflict: 'gasto_fijo_id,fecha', ignoreDuplicates: true }).select('descripcion,monto_ars')
        : { data: [], error: null };
    if (!anotados.error && hastaDia.length > 0) {
      await Promise.all(hastaDia.map((h) => supabase.from('gastos_fijos').update({ ultimo_generado: h.ultimo_generado }).eq('id', h.id)));
      listaFijos = listaFijos.map((g) => ({ ...g, ultimo_generado: hastaDia.some((h) => h.id === g.id) ? hoy : g.ultimo_generado }));
      const nuevos = anotados.data || [];
      if (nuevos.length > 0) {
        toast('Se descontaron solos: ' + nuevos.map((f) => (f.descripcion || 'Gasto fijo') + ' ' + pesos(f.monto_ars)).join(', '), { icon: '📌', duration: 6000 });
      }
    }
    const movimientos = await supabase.from('movimientos_caja').select('*').order('fecha', { ascending: false });
    return {
      faltaTabla: Boolean(movimientos.error || leidos.error),
      fijos: listaFijos,
      manuales: movimientos.error ? [] : (movimientos.data || []).map(leerMovimiento),
    };
  }
  const mostrar = (leido) => {
    setFaltaTabla(leido.faltaTabla);
    setFijos(leido.fijos);
    setManuales(leido.manuales);
  };
  const cargar = () => leer().then(mostrar);

  useEffect(() => {
    leer().then(mostrar);
  }, []);

  if (!manuales) return <p className="text-center p-8 text-gray-500">Cargando...</p>;

  const meses = mesesDelBalance(ventas, manuales);
  const mesActual = hoyArgentina().slice(0, 7);
  if (!meses.includes(mesActual)) meses.unshift(mesActual);
  const { ingresoVentas, ingresoManual, ingresos, gastos, balance, historial } = armarBalance({ ventas, manuales, mes });
  const visibles = filtrarHistorial(historial, filtro);
  const fijosMes = mes === TODOS ? null : fijosDelMes({ fijos, manuales, mes, hoy: hoyArgentina() });
  const fijosActivos = fijos.filter((g) => g.activo).length;
  const editando = form.id !== null;

  async function guardar() {
    const { fila, error } = filaDeFormulario(form);
    if (error) {
      toast.error(error);
      return;
    }
    const consulta = editando
      ? supabase.from('movimientos_caja').update(fila).eq('id', form.id)
      : supabase.from('movimientos_caja').insert([fila]);
    const resultado = await consulta;
    if (resultado.error) {
      toast.error(errorDeTabla(resultado.error), { duration: 6000 });
      return;
    }
    toast.success(editando ? 'Cambios guardados' : (fila.tipo === 'gasto' ? 'Gasto' : 'Ingreso') + ' cargado: ' + pesos(fila.monto_ars));
    // Muestra el mes del movimiento recien cargado
    if (mes !== TODOS) setMes(fila.fecha.slice(0, 7));
    setForm({ ...formVacio(), tipo: fila.tipo });
    await cargar();
  }

  async function borrar(m) {
    const { error } = await supabase.from('movimientos_caja').delete().eq('id', m.id);
    if (error) {
      toast.error('No se pudo borrar: ' + error.message);
      return;
    }
    setBorrando(null);
    if (form.id === m.id) setForm(formVacio());
    toast.success('Borrado');
    await cargar();
  }

  const editar = (m) => {
    setBorrando(null);
    setForm({
      id: m.id, tipo: m.tipo, monto: montoConPuntos(String(m.monto).replace('.', ',')), fecha: m.dia, descripcion: m.descripcion,
      medio: m.medio || '', deGastoFijo: Boolean(m.gasto_fijo_id),
    });
    refFormulario.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Gasto | Ingreso | Gasto fijo: arriba de los dos formularios. Gasto fijo abre su formulario y su lista.
  const elegirTipo = (tipo) => {
    if (tipo === 'fijo') {
      setVista('fijos');
      return;
    }
    setVista('movimientos');
    setForm(form.id !== null && form.tipo === tipo ? form : { ...formVacio(), tipo });
  };
  const selectorTipo = (
    <div className="grid grid-cols-3 gap-2">
      {[
        ['gasto', 'Gasto', 'bg-red-600 text-white border-red-600'],
        ['ingreso', 'Ingreso', 'bg-blue-600 text-white border-blue-600'],
        ['fijo', 'Gasto fijo', 'bg-amber-500 text-white border-amber-500'],
      ].map(([tipo, texto, activo]) => {
        const elegido = tipo === 'fijo' ? vista === 'fijos' : vista === 'movimientos' && form.tipo === tipo;
        return (
          <button
            key={tipo}
            type="button"
            onClick={() => elegirTipo(tipo)}
            className={
              'py-2 rounded-lg text-sm font-bold border transition ' + (elegido ? activo : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50')
            }
          >
            {texto}
            {tipo === 'fijo' && fijosActivos > 0 ? ' (' + fijosActivos + ')' : ''}
          </button>
        );
      })}
    </div>
  );

  const claseFiltro = (f) =>
    'px-3 py-1.5 rounded-full text-xs font-bold border transition ' +
    (filtro === f ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50');

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between md:items-end gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-gray-800">Balance</h2>
          <p className="text-xs font-medium text-gray-500">
            Lo que entra, lo que sale y lo que queda. Las ventas se suman solas; los gastos los cargás vos abajo.
          </p>
        </div>
        <select
          value={mes}
          onChange={(e) => setMes(e.target.value)}
          aria-label="Mes del balance"
          className="w-full md:w-auto border border-gray-300 rounded-lg px-3 py-2.5 md:py-2 text-sm font-bold bg-white text-gray-700 outline-none shadow-sm cursor-pointer hover:bg-gray-50 transition"
        >
          {meses.map((m) => (
            <option key={m} value={m}>{nombreMes(m)}</option>
          ))}
          <option value={TODOS}>Histórico total</option>
        </select>
      </div>

      {faltaTabla && (
        <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          Falta actualizar la base de datos (correr sql/balance.sql). Mientras tanto se ven los ingresos por ventas, pero los gastos y los
          gastos fijos no se pueden guardar.
        </p>
      )}

      {/* INGRESO - GASTOS - BALANCE */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 grid grid-cols-3 divide-x divide-gray-200">
        <div className="min-w-0 p-3 md:p-5 text-center">
          <p className="text-gray-500 text-xs md:text-sm font-semibold">Ingreso</p>
          <p className="text-base md:text-3xl font-black mt-1 text-blue-600 break-words">{pesos(ingresos)}</p>
        </div>
        <div className="min-w-0 p-3 md:p-5 text-center">
          <p className="text-gray-500 text-xs md:text-sm font-semibold">Gastos</p>
          <p className="text-base md:text-3xl font-black mt-1 text-red-600 break-words">{pesos(gastos)}</p>
        </div>
        <div className="min-w-0 p-3 md:p-5 text-center">
          <p className="text-gray-500 text-xs md:text-sm font-semibold">Balance</p>
          <p className={'text-base md:text-3xl font-black mt-1 break-words ' + (balance < 0 ? 'text-red-600' : 'text-gray-900')}>
            {conSigno(balance)}
          </p>
        </div>
      </div>
      <p className="text-[11px] md:text-xs font-medium text-gray-500 -mt-2">
        Ingreso = {pesos(ingresoVentas)} de ventas (la plata que entró, igual que en la pestaña Ventas)
        {ingresoManual > 0 ? ' + ' + pesos(ingresoManual) + ' cargados a mano' : ''}. Balance = Ingreso menos Gastos
        {mes === TODOS ? ', desde el principio' : ', en ' + nombreMes(mes)}.
      </p>

      {/* GASTOS FIJOS DEL MES: lo que ya se desconto y lo que falta pagar */}
      {fijosMes && (fijosMes.falta > 0 || fijosMes.anotados > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 md:p-4 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-black text-amber-900">Gastos fijos de {nombreMes(mes)}</p>
            <p className="text-xs font-semibold text-amber-900">
              {fijosMes.anotados > 0 ? 'Ya se descontaron ' + pesos(fijosMes.descontado) + '. ' : ''}
              {fijosMes.falta > 0
                ? 'Faltan pagar ' + pesos(fijosMes.falta) + ': ' +
                  fijosMes.proximos.map((p) => p.gasto.descripcion + ' el ' + Number(p.dia.slice(8, 10)) + '/' + Number(p.dia.slice(5, 7))).join(', ') + '.'
                : 'No falta pagar ninguno este mes.'}
            </p>
            {fijosMes.falta > 0 && (
              <p className="text-xs font-bold text-amber-900 mt-0.5">
                Si pagás todos, te quedaría <span className={balance - fijosMes.falta < 0 ? 'text-red-600' : ''}>{conSigno(balance - fijosMes.falta)}</span>.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setVista('fijos')}
            className="shrink-0 bg-white border border-amber-300 text-amber-900 text-xs font-bold px-3 py-2 rounded-lg hover:bg-amber-100 transition"
          >
            Ver gastos fijos
          </button>
        </div>
      )}

      <div ref={refFormulario} className="scroll-mt-4" />
      {vista === 'fijos' && (
        <GastosFijos fijos={fijos} conBloqueo={conBloqueo} guardando={guardando} alCambiar={cargar} selector={selectorTipo} />
      )}

      {vista === 'movimientos' && (
      <div className="grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] gap-4 items-start">
        {/* CARGAR UN GASTO O UN INGRESO */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200 space-y-3 md:sticky md:top-4">
          <p className="text-sm font-black text-gray-900">{editando ? 'Editar movimiento' : 'Cargar plata que sale o entra'}</p>
          {selectorTipo}
          {editando && form.deGastoFijo && (
            <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              Este gasto lo anotó un gasto fijo: el cambio vale solo para este día. Para cambiarlo todos los meses, tocá "Gasto fijo".
            </p>
          )}
          <label className="block">
            <span className="text-xs font-bold text-gray-600">Monto (ARS)</span>
            <input
              inputMode="decimal"
              value={form.monto}
              onChange={(e) => setForm({ ...form, monto: montoConPuntos(e.target.value) })}
              placeholder="Ej: 15.000.000"
              className={claseInput + ' font-bold'}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-gray-600">Fecha</span>
            <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} className={claseInput} />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-gray-600">
              Detalle <span className="font-medium text-gray-400">(opcional)</span>
            </span>
            <input
              value={form.descripcion}
              maxLength={LIMITE_DESCRIPCION}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              placeholder={form.tipo === 'gasto' ? 'Ej: Pago a proveedor' : 'Ej: Plata que puse en caja'}
              className={claseInput}
            />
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
              className={
                'flex-1 text-white py-2.5 rounded-lg font-bold shadow-sm transition text-sm disabled:opacity-60 ' +
                (form.tipo === 'gasto' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700')
              }
            >
              {editando ? 'Guardar cambios' : form.tipo === 'gasto' ? 'Agregar gasto' : 'Agregar ingreso'}
            </button>
          </div>
        </div>

        {/* HISTORIAL */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-black text-gray-900">Historial</p>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setFiltro(TODOS)} className={claseFiltro(TODOS)}>Todo</button>
              <button type="button" onClick={() => setFiltro('ingreso')} className={claseFiltro('ingreso')}>Ingresos</button>
              <button type="button" onClick={() => setFiltro('gasto')} className={claseFiltro('gasto')}>Gastos</button>
            </div>
          </div>
          {visibles.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-500">
              {filtro === 'gasto' ? 'Todavía no hay gastos cargados en este período.' : 'No hay movimientos en este período.'}
            </p>
          ) : (
            <ul className={'divide-y divide-gray-200' + (mes === TODOS ? ' max-h-[40rem] overflow-y-auto' : '')}>
              {visibles.map((d) => {
                const t = textoDia(d.dia);
                return (
                  <li key={d.dia}>
                    <div className="px-4 py-2 bg-gray-50 flex items-center gap-3">
                      <span className="text-xl font-black text-gray-900 leading-none">{t.numero}</span>
                      <span className="flex-1 min-w-0 text-[11px] font-semibold text-gray-500 leading-tight">
                        {t.semana}
                        <br />
                        {t.fecha}
                      </span>
                      {d.ingresos > 0 && filtro !== 'gasto' && <span className="text-xs font-bold text-blue-600 whitespace-nowrap">{pesos(d.ingresos)}</span>}
                      {d.gastos > 0 && filtro !== 'ingreso' && <span className="text-xs font-bold text-red-600 whitespace-nowrap">{pesos(d.gastos)}</span>}
                    </div>
                    <ul className="divide-y divide-gray-100">
                      {d.movimientos.map((m) => (
                        <li key={m.clave} className="px-4 py-2.5 flex items-start gap-3">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-gray-800 break-words">
                              {m.origen === 'ventas'
                                ? 'Ventas del día'
                                : m.descripcion || (m.tipo === 'gasto' ? 'Gasto' : 'Ingreso')}
                            </span>
                            <span className="block text-[11px] font-medium text-gray-400">
                              {m.origen === 'ventas'
                                ? m.cantidad + ' movimiento(s) de la pestaña Ventas'
                                : m.gasto_fijo_id
                                ? 'Gasto fijo (se descontó solo)' + (m.medio ? ' - ' + m.medio : '')
                                : (m.tipo === 'gasto' ? 'Gasto' : 'Ingreso') + ' cargado a mano' + (m.medio ? ' - ' + m.medio : '')}
                            </span>
                            {m.origen === 'manual' && (
                              <span className="flex flex-wrap items-center gap-2 mt-1.5">
                                {borrando === m.id ? (
                                  <>
                                    <span className="text-xs font-bold text-gray-700">¿Borrar {pesos(m.monto)}?</span>
                                    <button type="button" disabled={guardando} onClick={conBloqueo(() => borrar(m))} className={claseBotonBorrar}>
                                      Sí, borrar
                                    </button>
                                    <button type="button" onClick={() => setBorrando(null)} className={claseBotonNo}>
                                      No
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button type="button" onClick={() => editar(m)} className={claseBotonEditar}>
                                      ✏️ Editar
                                    </button>
                                    <button type="button" onClick={() => setBorrando(m.id)} className={claseBotonBorrar}>
                                      🗑️ Borrar
                                    </button>
                                  </>
                                )}
                              </span>
                            )}
                            {m.origen === 'ventas' && alVerVentas && (
                              <span className="flex mt-1.5">
                                <button type="button" onClick={() => alVerVentas(m.dia)} className={claseBotonEditar}>
                                  ✏️ Ver o corregir en Ventas
                                </button>
                              </span>
                            )}
                          </span>
                          <span className={'shrink-0 text-sm font-black whitespace-nowrap ' + (m.tipo === 'gasto' ? 'text-red-600' : 'text-blue-600')}>
                            {m.tipo === 'gasto' ? '- ' : ''}
                            {pesos(m.monto)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
