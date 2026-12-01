import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import FirmaLambda from './FirmaLambda';
import SimuladorTarjeta from './SimuladorTarjeta';
import { AvisoCatalogo, GruposWhatsApp, InfoAlPie } from './BloquesCatalogo';
import { leerInfoCatalogo } from './infoCatalogo';

// Normaliza texto para comparar: quita caracteres raros, espacios repetidos y pasa a mayusculas
const normalizar = (v) =>
  String(v === null || v === undefined ? '' : v)
    .replace(/[^\w\sñÑáéíóúÁÉÍÓÚ.,%+-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

// Minusculas y sin tildes, para el traductor de colores
const sinTildes = (v) =>
  String(v === null || v === undefined ? '' : v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const TAMANO_PAGINA = 1000;

// Supabase devuelve como maximo 1000 filas por consulta: se pide por paginas hasta traer todo
async function traerTodo(armarConsulta) {
  const filas = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    const { data, error } = await armarConsulta().range(desde, desde + TAMANO_PAGINA - 1);
    if (error) return { data: null, error };
    filas.push(...data);
    if (data.length < TAMANO_PAGINA) return { data: filas, error: null };
  }
}

// Redondea a 4 decimales: los precios en USD admiten mas de 2 decimales para que
// el precio en pesos pueda quedar en un numero redondo
const redondear = (n) => Math.round((Number(n) || 0) * 10000) / 10000;

// Agrupa las unidades iguales en una sola fila. El precio NO forma parte de la clave:
// se muestra el promedio ponderado del lote, igual que en el panel de administracion.
const agruparCatalogo = (filas, claveFn) => {
  const grupos = filas.reduce((acc, f) => {
    const k = claveFn(f);
    if (!acc[k]) acc[k] = { ...f, cantidad: 0, precioTotal: 0 };
    acc[k].cantidad += 1;
    acc[k].precioTotal += Number(f.precio_usd) || 0;
    return acc;
  }, {});
  return Object.values(grupos).map((g) => ({ ...g, precio_usd: redondear(g.precioTotal / g.cantidad) }));
};

const claveCelular = (c) =>
  [normalizar(c.modelo), normalizar(c.capacidad), normalizar(c.color), Number(c.bateria) || 0, normalizar(c.detalles)].join('|');

const claveAccesorio = (a) =>
  [normalizar(a.tipo), normalizar(a.modelo), normalizar(a.color), normalizar(a.detalles)].join('|');

// ---------- Precios por tramo de cantidad (accesorios) ----------
// Cada accesorio puede tener tramos { desde, moneda: 'usd' | 'ars', precio }. Para una cantidad
// se usa el tramo con el mayor "desde" que no la supere; si no hay ninguno aplicable, el precio
// de lista. Devuelve el precio por unidad en USD y en pesos.
const precioPorCantidad = (tramos, cantidad, precioListaUsd, cot) => {
  let tramo = null;
  (tramos || []).forEach((t) => {
    if (t.desde <= cantidad && (!tramo || t.desde > tramo.desde)) tramo = t;
  });
  const lista = Number(precioListaUsd) || 0;
  if (!tramo) return { tramo: null, unitarioUsd: lista, unitarioArs: lista * cot };
  return tramo.moneda === 'ars'
    ? { tramo, unitarioUsd: cot ? tramo.precio / cot : 0, unitarioArs: tramo.precio }
    : { tramo, unitarioUsd: tramo.precio, unitarioArs: tramo.precio * cot };
};

// Rangos de la escala completa para mostrarla: "1 a 4 u.", "5 a 9 u.", "10 o mas u."
const describirTramos = (tramos, precioListaUsd, cot) => {
  const orden = [...tramos].sort((a, b) => a.desde - b.desde);
  const filas = [];
  if (orden.length > 0 && orden[0].desde > 1) {
    const hasta = orden[0].desde - 1;
    filas.push({ rango: hasta === 1 ? '1 u.' : '1 a ' + hasta + ' u.', ars: Math.round((Number(precioListaUsd) || 0) * cot) });
  }
  orden.forEach((t, i) => {
    const siguiente = orden[i + 1];
    const rango = siguiente
      ? siguiente.desde - 1 === t.desde
        ? t.desde + ' u.'
        : t.desde + ' a ' + (siguiente.desde - 1) + ' u.'
      : t.desde + ' o mas u.';
    filas.push({ rango, ars: Math.round(precioPorCantidad([t], t.desde, 0, cot).unitarioArs) });
  });
  return filas;
};

// Atajos de cantidad: el comienzo de cada tramo cargado o, si no hay, x5 y x10
const atajosDeCantidad = (tramos, stock) => {
  const base = tramos.length > 0 ? tramos.map((t) => t.desde).filter((n) => n > 1) : [5, 10];
  return [...new Set(base)].sort((a, b) => a - b).filter((n) => n <= stock);
};

function BotonConsultar({ href }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center justify-center gap-0.5 bg-white border border-green-500 text-green-700 rounded-md px-1.5 py-1.5 text-[10px] md:text-xs font-bold hover:bg-green-50 transition"
    >
      <img
        src="/logo-whatsapp.png"
        alt=""
        className="w-3 h-3 object-contain"
        onError={(e) => { e.target.style.display = 'none'; }}
      />
      Consultar
    </a>
  );
}

// Convierte "128GB" o "1TB" a un numero comparable
const capacidadANumero = (cap) => {
  const m = String(cap || '').toUpperCase().match(/(\d+(?:[.,]\d+)?)\s*(TB|GB)?/);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(',', '.'));
  return m[2] === 'TB' ? n * 1000 : n;
};

const comparar = (a, b) => String(a || '').localeCompare(String(b || ''), 'es', { numeric: true, sensitivity: 'base' });

// Orden: modelo, capacidad, color, precio
const compararCelulares = (a, b) => {
  const porModelo = comparar(a.modelo, b.modelo);
  if (porModelo !== 0) return porModelo;
  const porCapacidad = capacidadANumero(a.capacidad) - capacidadANumero(b.capacidad);
  if (porCapacidad !== 0) return porCapacidad;
  const porColor = comparar(a.color, b.color);
  if (porColor !== 0) return porColor;
  return (Number(a.precio_usd) || 0) - (Number(b.precio_usd) || 0);
};

// Orden: tipo, modelo, color, precio
const compararAccesorios = (a, b) => {
  const porTipo = comparar(a.tipo, b.tipo);
  if (porTipo !== 0) return porTipo;
  const porModelo = comparar(a.modelo, b.modelo);
  if (porModelo !== 0) return porModelo;
  const porColor = comparar(a.color, b.color);
  if (porColor !== 0) return porColor;
  return (Number(a.precio_usd) || 0) - (Number(b.precio_usd) || 0);
};

// Familia de un modelo: el nombre normalizado sin la palabra "iPhone", para que "iPhone 13" y
// "13" queden juntos.
const familiaDeModelo = (modelo) => normalizar(modelo).replace(/^IPHONE\s*/, '');

// iPhone que se cargan sin numero adelante ("SE 2022", "XR", "XS MAX")
const IPHONE_SIN_NUMERO = ['SE', 'X', 'XR', 'XS'];

// Marca de un celular segun su modelo. Los iPhone ("13 PRO", "iPhone 13", "XR") devuelven '';
// el resto lleva la marca como primera palabra ("Samsung A55" -> "SAMSUNG").
const marcaDeModelo = (modelo) => {
  const texto = familiaDeModelo(modelo);
  const primera = texto.split(' ')[0];
  if (texto === '' || /^\d/.test(texto) || IPHONE_SIN_NUMERO.includes(primera)) return '';
  return primera;
};

// Orden jerarquico, igual en el catalogo y en el panel:
// 1. Marca: primero los iPhone, despues cada marca junta en orden alfabetico.
// 2. Familia del modelo en orden natural (13, 13 PRO, 14, 14 PRO...); en accesorios, el tipo.
// 3. Solo dentro de cada familia, de menor a mayor precio.
// Asi un equipo de gama alta vendido barato no queda por encima de los de gama menor.
const ordenarPorPrecio = (lista, obtenerFamilia, desempate, obtenerMarca = () => '') => {
  const precio = (item) => Number(item.precio_usd) || 0;
  return [...lista].sort((a, b) => {
    const ma = obtenerMarca(a);
    const mb = obtenerMarca(b);
    if (ma !== mb) return ma === '' ? -1 : mb === '' ? 1 : comparar(ma, mb);
    const fa = normalizar(obtenerFamilia(a));
    const fb = normalizar(obtenerFamilia(b));
    // Los iPhone con letras (X, XR, XS, SE) son de gama mas baja: van antes que los numerados
    const conNumero = (f) => (/^\d/.test(f) ? 1 : 0);
    if (fa !== fb) return conNumero(fa) - conNumero(fb) || comparar(fa, fb);
    return precio(a) - precio(b) || desempate(a, b);
  });
};

// Arma la lista de filas insertando un renglon separador cada vez que cambia la familia
// (por ejemplo de "13" a "13 PRO"). Cuando cambia la capacidad dentro de la misma familia
// se marca la fila con una division mas fina.
const armarFilasConSeparador = (lista, obtenerFamilia, obtenerEtiqueta, obtenerSub) => {
  const filas = [];
  let familiaPrevia = null;
  let subPrevia = null;
  let contador = 0;

  lista.forEach((item) => {
    const familia = normalizar(obtenerFamilia(item));
    const sub = obtenerSub ? normalizar(obtenerSub(item)) : '';
    const cambioFamilia = familia !== familiaPrevia;

    if (cambioFamilia) {
      filas.push({ tipo: 'separador', key: 'sep-' + filas.length, etiqueta: obtenerEtiqueta(item) });
    }
    filas.push({
      tipo: 'fila',
      key: 'fila-' + filas.length,
      item,
      cambioSub: !cambioFamilia && sub !== subPrevia,
      zebra: contador % 2 === 0,
    });

    contador += 1;
    familiaPrevia = familia;
    subPrevia = sub;
  });

  return filas;
};

// El catalogo muestra lo que esta en el local para vender y, ademas, los equipos que tiene un
// revendedor y el dueno marco "Mostrar en el catalogo" (siguen en la cuenta del revendedor). Lo
// senado no aparece. Se piden solo las columnas publicas: el costo nunca viaja al navegador.
const ESTADO_CATALOGO = 'disponible';
const FILTRO_CATALOGO = 'estado.eq.disponible,and(estado.eq.revendedor,mostrar_catalogo.is.true)';

// Si la base todavia no tiene la columna mostrar_catalogo (sql/mostrar-revendedores.sql), se
// muestra solo lo disponible, como antes
async function traerPublicos(tabla, columnas) {
  const conRevendedores = await traerTodo(() => supabase.from(tabla).select(columnas).or(FILTRO_CATALOGO).order('id'));
  if (!conRevendedores.error) return conRevendedores;
  return traerTodo(() => supabase.from(tabla).select(columnas).eq('estado', ESTADO_CATALOGO).order('id'));
}

function Catalogo() {
  const [celularesAgrupados, setCelularesAgrupados] = useState([]);
  const [accesoriosAgrupados, setAccesoriosAgrupados] = useState([]);
  const [cotizacion, setCotizacion] = useState(1250);
  const [escalas, setEscalas] = useState({}); // precios por cantidad: clave del accesorio -> tramos
  const [cantidades, setCantidades] = useState({}); // cantidad elegida por accesorio
  const [cargando, setCargando] = useState(true);
  const [huboError, setHuboError] = useState(false);
  const [esAdmin, setEsAdmin] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [tabActiva, setTabActiva] = useState('celulares');
  // Aviso, recuadros y grupos de WhatsApp que escribe el dueno (sin la tabla, los textos iniciales)
  const [info, setInfo] = useState(() => leerInfoCatalogo(null));

  const numeroMontech = '5493885265866';

  useEffect(() => {
    document.title = 'Montech | Catalogo';

    async function cargarDatos() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) setEsAdmin(true);

        // Las vistas publicas no incluyen el costo de compra
        const { data: configData } = await supabase
          .from('catalogo_config')
          .select('cotizacion_dolar')
          .single();

        if (configData) setCotizacion(Number(configData.cotizacion_dolar) || 1250);

        // Si la tabla todavia no existe, quedan los textos iniciales
        const { data: infoData, error: errorInfo } = await supabase
          .from('catalogo_info')
          .select('aviso,bloques,grupos')
          .eq('id', 1);
        if (!errorInfo && infoData) setInfo(leerInfoCatalogo(infoData[0]));

        // Precios por cantidad de los accesorios: si no estan disponibles, se usa el precio de lista
        const { data: escalasData } = await traerTodo(() =>
          supabase.from('escalas_precio').select('clave,desde,moneda,precio').order('desde')
        );
        if (escalasData) {
          const mapa = {};
          escalasData.forEach((r) => {
            (mapa[r.clave] = mapa[r.clave] || []).push({ desde: r.desde, moneda: r.moneda, precio: Number(r.precio) });
          });
          setEscalas(mapa);
        }

        const { data: celularesData, error: errorCelulares } = await traerPublicos('celulares', 'id,modelo,capacidad,color,bateria,precio_usd,detalles');

        if (celularesData) {
          setCelularesAgrupados(ordenarPorPrecio(agruparCatalogo(celularesData, claveCelular), (x) => familiaDeModelo(x.modelo), compararCelulares, (x) => marcaDeModelo(x.modelo)));
        }

        const { data: accesoriosData, error: errorAccesorios } = await traerPublicos('accesorios', 'id,tipo,modelo,color,precio_usd,detalles');
        if (errorCelulares || errorAccesorios) setHuboError(true);

        if (accesoriosData) {
          setAccesoriosAgrupados(ordenarPorPrecio(agruparCatalogo(accesoriosData, claveAccesorio), (x) => x.tipo, compararAccesorios));
        }
      } catch (error) {
        console.error(error.message);
        setHuboError(true);
      } finally {
        setCargando(false);
      }
    }

    cargarDatos();
  }, []);

  const cambiarTab = (tab) => {
    setTabActiva(tab);
    setBusqueda('');
  };

  // Traduce el texto del color de la BD a un circulo CSS de Tailwind
  const renderizarCirculoColor = (valorColor) => {
    if (!valorColor) return null;
    const c = sinTildes(valorColor);
    let claseColor;
    let conBorde = false;

    if (c.includes('negro') || c.includes('medianoche') || c.includes('black') || c.includes('midnight')) claseColor = 'bg-gray-900';
    else if (c.includes('blanco') || c.includes('estelar') || c.includes('white') || c.includes('starlight')) { claseColor = 'bg-white'; conBorde = true; }
    else if (c.includes('plata') || c.includes('silver') || c.includes('titanio')) claseColor = 'bg-gray-300';
    else if (c.includes('gris') || c.includes('grafito') || c.includes('gray') || c.includes('grey') || c.includes('space')) claseColor = 'bg-gray-600';
    else if (c.includes('rosa') || c.includes('pink')) claseColor = 'bg-pink-300';
    else if (c.includes('oro') || c.includes('dorado') || c.includes('gold') || c.includes('desierto')) claseColor = 'bg-yellow-200';
    else if (c.includes('azul') || c.includes('celeste') || c.includes('blue')) claseColor = 'bg-blue-500';
    else if (c.includes('morado') || c.includes('violeta') || c.includes('purpura') || c.includes('lila') || c.includes('purple')) claseColor = 'bg-purple-600';
    else if (c.includes('verde') || c.includes('green')) claseColor = 'bg-emerald-500';
    else if (c.includes('amarillo') || c.includes('yellow')) claseColor = 'bg-yellow-400';
    else if (c.includes('naranja') || c.includes('orange')) claseColor = 'bg-orange-500';
    else if (c.includes('rojo') || c.includes('red')) claseColor = 'bg-red-600';
    else {
      // Color desconocido: se filtran caracteres raros y se muestra solo el texto
      const textoLimpio = String(valorColor).replace(/[^\w\sñÑáéíóúÁÉÍÓÚ-]/gi, '').trim();
      if (!textoLimpio) return null;
      return <span className="ml-1 text-[9px] text-gray-600 font-medium uppercase">{textoLimpio}</span>;
    }

    return (
      <span
        className={'inline-block w-2.5 h-2.5 md:w-3 md:h-3 rounded-full ml-1 align-middle shadow-sm ' + claseColor + (conBorde ? ' border border-gray-300' : '')}
      />
    );
  };

  const limpiarTexto = (t) => (t ? String(t).replace(/[^\w\sñÑáéíóúÁÉÍÓÚ-]/gi, '').trim() : '');

  const linkWsp = (mensaje) => 'https://wa.me/' + numeroMontech + '?text=' + encodeURIComponent(mensaje);

  // Arma "(Negro, bateria 85%, detalle)" con los datos que tenga el equipo
  const armarDescripcion = (partes) => {
    const lista = partes.filter(Boolean);
    return lista.length > 0 ? ' (' + lista.join(', ') + ')' : '';
  };

  const linkConsultaCelular = (celu, precioPesos) => {
    const precio = Math.round(precioPesos).toLocaleString('es-AR');
    const descripcion = armarDescripcion([
      limpiarTexto(celu.color),
      celu.bateria ? 'batería ' + celu.bateria + '%' : '',
      String(celu.detalles || '').trim(),
    ]);
    const mensaje =
      'Hola Montech! Vi en tu catálogo el ' + celu.modelo + ' ' + (celu.capacidad || '') +
      descripcion + ' a $' + precio + '. ¿Tenés stock?';
    return linkWsp(mensaje);
  };

  // Precio de un accesorio segun la cantidad elegida: usa los precios por cantidad que cargo
  // el dueno (por tramo) y, si no hay ninguno aplicable, el precio de lista
  const cotizarAccesorio = (acc) => {
    const clave = claveAccesorio(acc);
    const tramos = escalas[clave] || [];
    const cantidad = Math.min(acc.cantidad, Math.max(1, cantidades[clave] || 1));
    const precio = precioPorCantidad(tramos, cantidad, acc.precio_usd, cotizacion);
    const unitario = Math.round(precio.unitarioArs);
    const lista = Math.round(Number(acc.precio_usd) * cotizacion);
    return { clave, tramos, cantidad, aplica: Boolean(precio.tramo) && unitario < lista, unitario, total: unitario * cantidad };
  };

  const cambiarCantidad = (clave, cantidad) => setCantidades({ ...cantidades, [clave]: cantidad });

  const linkConsultaAccesorio = (acc, cotizado) => {
    const descripcion = armarDescripcion([limpiarTexto(acc.color), String(acc.detalles || '').trim()]);
    const producto = 'el accesorio ' + acc.tipo + ' ' + acc.modelo + descripcion;
    const unitario = cotizado.unitario.toLocaleString('es-AR');
    const mensaje =
      cotizado.cantidad > 1
        ? 'Hola Montech! Vi en tu catálogo ' + producto + '. Quiero ' + cotizado.cantidad + ' unidades a $' + unitario +
          ' c/u' + (cotizado.aplica ? ' (precio por cantidad)' : '') +
          ', total $' + cotizado.total.toLocaleString('es-AR') + '. ¿Tenés stock?'
        : 'Hola Montech! Vi en tu catálogo ' + producto + ' a $' + unitario + '. ¿Tenés stock?';
    return linkWsp(mensaje);
  };

  const termino = busqueda.toLowerCase().trim();

  const celularesFiltrados = celularesAgrupados.filter((celu) => {
    if (!termino) return true;
    return (
      (celu.modelo || '').toLowerCase().includes(termino) ||
      (celu.color || '').toLowerCase().includes(termino) ||
      (celu.capacidad || '').toLowerCase().includes(termino)
    );
  });

  const accesoriosFiltrados = accesoriosAgrupados.filter((acc) => {
    if (!termino) return true;
    return (
      (acc.tipo || '').toLowerCase().includes(termino) ||
      (acc.modelo || '').toLowerCase().includes(termino) ||
      (acc.color || '').toLowerCase().includes(termino)
    );
  });

  const filasCelulares = armarFilasConSeparador(
    celularesFiltrados,
    (c) => familiaDeModelo(c.modelo),
    (c) => familiaDeModelo(c.modelo),
    (c) => c.capacidad
  );

  const filasAccesorios = armarFilasConSeparador(
    accesoriosFiltrados,
    (a) => a.tipo,
    (a) => String(a.tipo || '').toUpperCase(),
    (a) => a.modelo
  );

  const claseSeparador =
    'bg-gray-200 text-gray-600 text-[9px] md:text-[11px] font-bold uppercase tracking-wider px-2 py-1 border-y border-gray-300';

  if (cargando) {
    return <div className="p-10 text-center font-bold text-gray-600">Cargando catalogo...</div>;
  }

  if (huboError) {
    return (
      <div className="p-10 text-center">
        <p className="font-bold text-gray-700">No pudimos cargar el catalogo.</p>
        <p className="text-sm text-gray-500 mt-1">Revisa tu conexion a internet e intenta de nuevo.</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 bg-gray-900 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-gray-800 transition"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
    <div className="relative p-1.5 w-full max-w-4xl mx-auto font-sans bg-white pb-4 flex-1 flex flex-col">
      {esAdmin && (
        <a
          href="/admin"
          className="absolute top-2 right-2 bg-gray-900 text-white px-3 py-1.5 rounded-md text-xs font-bold shadow-md hover:bg-gray-800 transition"
        >
          Volver al Panel
        </a>
      )}

      {/* logo-catalogo.png es el logo recortado (logo.png tiene mucho margen vacio alrededor) */}
      <div className="flex justify-center items-center mb-3 mt-4">
        <img
          src="/logo-catalogo.png"
          alt="Montech Jujuy"
          className="h-24 md:h-32 object-contain drop-shadow-xl"
          onError={(e) => { e.target.style.display = 'none'; }}
        />
      </div>

      <AvisoCatalogo texto={info.aviso} />
      <GruposWhatsApp grupos={info.grupos} />

      {/* PESTAÑAS */}
      <div className="flex gap-2 mb-2">
        <button
          onClick={() => cambiarTab('celulares')}
          className={
            'flex-1 py-2 rounded-xl text-sm font-bold border transition ' +
            (tabActiva === 'celulares'
              ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
              : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50')
          }
        >
          Celulares
        </button>
        <button
          onClick={() => cambiarTab('accesorios')}
          className={
            'flex-1 py-2 rounded-xl text-sm font-bold border transition ' +
            (tabActiva === 'accesorios'
              ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
              : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50')
          }
        >
          Accesorios
        </button>
        <button
          onClick={() => cambiarTab('tarjeta')}
          className={
            'flex-1 py-2 rounded-xl text-sm font-bold border transition ' +
            (tabActiva === 'tarjeta'
              ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
              : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50')
          }
        >
          Con tarjeta
        </button>
      </div>

      {/* SIMULADOR DE CUOTAS CON TARJETA */}
      {tabActiva === 'tarjeta' && (
        <SimuladorTarjeta celulares={celularesAgrupados} cotizacion={cotizacion} numeroWhatsApp={numeroMontech} />
      )}

      {tabActiva !== 'tarjeta' && (
      <div className="mb-3">
        <input
          type="text"
          placeholder={tabActiva === 'celulares' ? 'Buscar por modelo, capacidad o color' : 'Buscar por tipo, modelo o color'}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="w-full border border-gray-300 p-2 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-200 outline-none transition text-sm"
        />
      </div>
      )}

      {/* TABLA CELULARES */}
      {tabActiva === 'celulares' && (
        <div className="shadow-sm border border-gray-300 rounded-lg w-full overflow-hidden">
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className="bg-[#e4ecfa] border-b border-gray-300 text-gray-900 text-[9px] md:text-[11px] uppercase font-bold tracking-tight">
                <th className="py-1.5 px-0.5 text-center w-[8%]">Cant</th>
                <th className="py-1.5 px-1 text-left w-[38%]">Modelo / Color</th>
                <th className="py-1.5 px-0.5 text-center w-[10%]">Bat</th>
                <th className="py-1.5 px-1 text-right w-[21%]">Precio</th>
                <th className="py-1.5 px-0.5 text-center w-[23%]"></th>
              </tr>
            </thead>
            <tbody>
              {filasCelulares.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center p-6 text-gray-500 text-sm">
                    No se encontraron equipos con esa busqueda.
                  </td>
                </tr>
              )}

              {filasCelulares.map((fila) => {
                if (fila.tipo === 'separador') {
                  return (
                    <tr key={fila.key}>
                      <td colSpan="5" className={claseSeparador}>{fila.etiqueta}</td>
                    </tr>
                  );
                }

                const celu = fila.item;
                const precioPesos = Number(celu.precio_usd) * cotizacion;
                return (
                  <tr
                    key={fila.key}
                    className={
                      'border-b border-gray-200 ' +
                      (fila.cambioSub ? 'border-t-2 border-t-gray-300 ' : '') +
                      (fila.zebra ? 'bg-white' : 'bg-gray-50')
                    }
                  >
                    <td className="py-1 px-0.5 text-center font-bold text-blue-600 bg-blue-50 text-[11px]">
                      {celu.cantidad}
                    </td>
                    <td className="py-1 px-1 align-middle break-words">
                      <div className="font-bold text-gray-800 text-xs md:text-[13px] leading-tight">
                        {celu.modelo}
                        <span className="font-medium text-gray-500 text-[10px] md:text-xs ml-1">{celu.capacidad}</span>
                        {renderizarCirculoColor(celu.color)}
                      </div>
                      {celu.detalles && (
                        <div className="text-[9px] md:text-[11px] text-gray-500 leading-tight mt-0.5">{celu.detalles}</div>
                      )}
                    </td>
                    <td className="py-1 px-0.5 text-center font-medium text-gray-600 text-[10px] md:text-xs">
                      {celu.bateria ? celu.bateria + '%' : '-'}
                    </td>
                    <td className="py-1 px-1 text-right font-bold text-gray-900 text-[11px] md:text-sm leading-tight whitespace-nowrap">
                      $ {Math.round(precioPesos).toLocaleString('es-AR')}
                    </td>
                    <td className="py-1 px-0.5 text-center">
                      <BotonConsultar href={linkConsultaCelular(celu, precioPesos)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TABLA ACCESORIOS */}
      {tabActiva === 'accesorios' && (
        <div className="shadow-sm border border-gray-300 rounded-lg w-full overflow-hidden">
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className="bg-[#e4ecfa] border-b border-gray-300 text-gray-900 text-[9px] md:text-[11px] uppercase font-bold tracking-tight">
                <th className="py-1.5 px-0.5 text-center w-[8%]">Cant</th>
                <th className="py-1.5 px-1 text-left w-[48%]">Accesorio / Color</th>
                <th className="py-1.5 px-1 text-right w-[21%]">Precio</th>
                <th className="py-1.5 px-0.5 text-center w-[23%]"></th>
              </tr>
            </thead>
            <tbody>
              {filasAccesorios.length === 0 && (
                <tr>
                  <td colSpan="4" className="text-center p-6 text-gray-500 text-sm">
                    {accesoriosAgrupados.length === 0
                      ? 'Por el momento no hay accesorios disponibles.'
                      : 'No se encontraron accesorios con esa busqueda.'}
                  </td>
                </tr>
              )}

              {filasAccesorios.map((fila) => {
                if (fila.tipo === 'separador') {
                  return (
                    <tr key={fila.key}>
                      <td colSpan="4" className={claseSeparador}>{fila.etiqueta}</td>
                    </tr>
                  );
                }

                const acc = fila.item;
                const cotizado = cotizarAccesorio(acc);
                const claseBotonCantidad = 'w-6 h-6 md:w-7 md:h-7 text-sm font-black text-gray-700 hover:bg-gray-100 disabled:opacity-30';
                return (
                  <tr
                    key={fila.key}
                    className={
                      'border-b border-gray-200 ' +
                      (fila.cambioSub ? 'border-t-2 border-t-gray-300 ' : '') +
                      (fila.zebra ? 'bg-white' : 'bg-gray-50')
                    }
                  >
                    <td className="py-1 px-0.5 text-center font-bold text-blue-600 bg-blue-50 text-[11px]">
                      {acc.cantidad}
                    </td>
                    <td className="py-1 px-1 align-middle break-words">
                      <div className="font-bold text-gray-800 text-xs md:text-[13px] leading-tight">
                        {acc.tipo}
                        <span className="font-medium text-gray-500 text-[10px] md:text-xs ml-1">{acc.modelo}</span>
                        {renderizarCirculoColor(acc.color)}
                      </div>
                      {acc.detalles && (
                        <div className="text-[9px] md:text-[11px] text-gray-500 leading-tight mt-0.5">{acc.detalles}</div>
                      )}
                      {cotizado.tramos.length > 0 && (
                        <div className="text-[9px] md:text-[11px] font-semibold text-green-700 leading-tight mt-0.5">
                          {describirTramos(cotizado.tramos, acc.precio_usd, cotizacion)
                            .map((f) => f.rango + ': $ ' + f.ars.toLocaleString('es-AR'))
                            .join(' | ')}
                        </div>
                      )}
                      {acc.cantidad > 1 && (
                        <div className="mt-1 inline-flex items-center border border-gray-300 rounded-md overflow-hidden bg-white align-middle">
                          <button
                            type="button"
                            aria-label="Restar una unidad"
                            disabled={cotizado.cantidad <= 1}
                            onClick={() => cambiarCantidad(cotizado.clave, cotizado.cantidad - 1)}
                            className={claseBotonCantidad}
                          >
                            -
                          </button>
                          <span className="min-w-7 px-1 text-center text-[11px] md:text-xs font-bold text-gray-800">x{cotizado.cantidad}</span>
                          <button
                            type="button"
                            aria-label="Sumar una unidad"
                            disabled={cotizado.cantidad >= acc.cantidad}
                            onClick={() => cambiarCantidad(cotizado.clave, cotizado.cantidad + 1)}
                            className={claseBotonCantidad}
                          >
                            +
                          </button>
                        </div>
                      )}
                      {atajosDeCantidad(cotizado.tramos, acc.cantidad).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => cambiarCantidad(cotizado.clave, n)}
                          className={
                            'mt-1 ml-1 h-6 md:h-7 px-1.5 rounded-md border text-[10px] md:text-xs font-bold align-middle ' +
                            (cotizado.cantidad === n ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100')
                          }
                        >
                          x{n}
                        </button>
                      ))}
                    </td>
                    <td className="py-1 px-1 text-right leading-tight">
                      <div className="font-bold text-gray-900 text-[11px] md:text-sm whitespace-nowrap">
                        $ {cotizado.total.toLocaleString('es-AR')}
                      </div>
                      {cotizado.cantidad > 1 && (
                        <div className="text-[9px] md:text-[11px] text-gray-500 whitespace-nowrap">
                          {cotizado.cantidad} x $ {cotizado.unitario.toLocaleString('es-AR')}
                        </div>
                      )}
                      {cotizado.aplica && (
                        <div className="text-[9px] md:text-[11px] font-bold text-green-700 whitespace-nowrap">
                          Precio por cantidad
                        </div>
                      )}
                    </td>
                    <td className="py-1 px-0.5 text-center">
                      <BotonConsultar href={linkConsultaAccesorio(acc, cotizado)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-2 text-right text-[10px] text-gray-400 font-semibold px-1">
        Cotizacion de referencia USD: ${cotizacion.toLocaleString('es-AR')}
      </div>

      <InfoAlPie bloques={info.bloques} />

      <div className="mt-auto pt-6 pb-2 flex flex-col items-center w-full">
        <a
          href="https://instagram.com/montech.jujuy"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 text-gray-700 hover:text-black transition mb-4 bg-gray-50 px-4 py-2 rounded-full border border-gray-200 shadow-sm"
        >
          <img
            src="/logo-instagram.png"
            alt="Instagram"
            className="w-4 h-4 object-contain"
            onError={(e) => { e.target.style.display = 'none'; }}
          />
          <span className="font-bold text-xs tracking-wide">@montech.jujuy</span>
        </a>

        <div className="w-[80%] border-t border-gray-200 mb-3"></div>

        <div className="w-full px-3 flex items-center justify-between gap-3 text-[11px] font-medium text-gray-400">
          <span>© {new Date().getFullYear()} Montech Jujuy. Todos los derechos reservados.</span>

          {/* Candado discreto: lleva al login, o directo al panel si ya hay sesion iniciada */}
          <a
            href="/admin"
            className="shrink-0 text-gray-300 hover:text-gray-700 transition p-1"
            title="Acceso Administrativo"
            aria-label="Acceso Administrativo"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </a>
        </div>
      </div>
    </div>
    <FirmaLambda />
    </div>
  );
}

export default Catalogo;