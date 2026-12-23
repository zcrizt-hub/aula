import { useEffect, useRef, useState } from 'preact/hooks';
import {
  sb, q, ir, conCache, color, textoVence, urgente, diaCorto, cuando, primerNombre, fuenteDe,
  urlValida, normalizarUrl, comprimirFoto, aDataUrl, kb, encolar, leerCola, vaciarCola, enviarEntrega,
  esErrorDeRed, enLinea, leerCache,
} from './lib.js';
import { html, I, Cabecera, SinRed, Cargando, Fallo, estiloClase, toast, useEnLinea, useCarga, DetalleActividad, Buscador, coincide } from './ui.js';

const fuenteItem = (i) => (i.url ? i.fuente || fuenteDe(i.url) : i.foto_path ? 'Foto' : 'Texto');
export const Privacidad = () => html`<p class="privacidad">Solo guardamos tu nombre y lo que entregas. Tus fotos las ve solo tu profe y se borran cuando borra la tarea o la clase.</p>`;

// ---------------- Bienvenida (primera vez) ----------------
export function Bienvenida() {
  return html`<div class="pantalla">
    <main class="centro" style="gap:24px">
      <img class="logo" src="./icono.svg" alt="" width="88" height="88" />
      <div style="display:flex;flex-direction:column;gap:10px;align-items:center">
        <h1>Crea tu primera clase</h1>
        <p>Gratis y sin perder nada en el grupo de WhatsApp: publicas la tarea una vez y ves quién entregó.</p>
      </div>
      <ol class="pasos-lista" aria-label="Cómo funciona">
        ${[['Ponle nombre y color', 'Por ejemplo, «Inglés básico»'], ['Comparte el código', 'Por WhatsApp. Tus alumnos no necesitan correo'], ['Publica tareas y material', 'Un texto, una foto de la pizarra o un enlace']]
          .map(([t, d], i) => html`<li key=${i}><span class="num" aria-hidden="true">${i + 1}</span><span><span class="t">${t}</span><span class="d">${d}</span></span></li>`)}
      </ol>
      <div style="width:100%;display:flex;flex-direction:column;gap:8px">
        <a class="btn" href="#/profe/cuenta">Crear mi primera clase</a>
        <a class="btn secundario" href="#/entrar">Soy alumno: entrar con código</a>
      </div>
      <${Privacidad} />
    </main>
  </div>`;
}

// ---------------- Entrar con código ----------------
export function Entrar({ codigo: codigoInicial, esProfe }) {
  const [codigo, setCodigo] = useState(codigoInicial || '');
  const [nombre, setNombre] = useState(localStorage.getItem('miNombre') || '');
  const [err, setErr] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enLineaAhora = useEnLinea();

  const pedir = async (e) => {
    e?.preventDefault();
    setErr(''); setOcupado(true);
    try {
      let { data: { session } } = await sb.auth.getSession();
      if (!session) {
        const r = await sb.auth.signInAnonymously();
        if (r.error) throw r.error;
      }
      const [fila] = await q(sb.rpc('pedir_entrar', { p_codigo: codigo, p_nombre: nombre.trim() }));
      localStorage.setItem('miNombre', nombre.trim());
      localStorage.setItem('claseAlumno', fila.clase_id);
      const despues = sessionStorage.getItem('despues');
      if (fila.estado === 'aceptado') sessionStorage.removeItem('despues');
      ir(fila.estado === 'aceptado' ? (despues || '/alumno/tareas') : '/espera/' + fila.clase_id);
    } catch (e2) {
      const m = String(e2.message || e2);
      setErr(/codigo_no_existe/.test(m) ? 'No encontramos esa clase. Revisa el código con tu profe.'
        : esErrorDeRed(e2) ? 'Sin conexión. Intenta otra vez cuando tengas internet.'
        : /rate limit|too many/i.test(m) ? 'Muchos alumnos entrando a la vez. Espera un minuto y vuelve a intentar.'
        : m);
    } finally { setOcupado(false); }
  };

  if (esProfe) {
    return html`<div class="pantalla"><${Cabecera} titulo="Entrar como alumno" volverA="/profe" />
      <main class="centro"><p>Estás con tu cuenta de profe. Para probar como alumno, abre la app en otro teléfono o en una ventana privada del navegador.</p>
      <a class="btn" style="max-width:320px" href="#/profe">Volver a mi clase</a></main></div>`;
  }
  const puede = codigo.replace(/[^A-Za-z0-9]/g, '').length >= 5 && nombre.trim().length >= 2;
  return html`<form class="pantalla" onSubmit=${pedir}>
    <main style="flex:1;display:flex;flex-direction:column;gap:24px;padding:40px 20px 24px">
      <div style="display:flex;flex-direction:column;gap:10px">
        <img class="logo" src="./icono.svg" alt="" width="64" height="64" />
        <h1 style="margin:0;font-family:var(--titulo);font-size:30px;font-weight:800;letter-spacing:-.02em">Entra a tu clase</h1>
        <p style="margin:0;font-size:16px;line-height:1.5;color:#4B5A58">Solo necesitas el código que te dio tu profe y tu nombre. Sin correo ni contraseña.</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:18px">
        <div class="campo">
          <label for="code">Código de clase</label>
          <input id="code" class="entrada codigo" autocapitalize="characters" autocomplete="off" placeholder="Ej.: MAT-4821" maxlength="12"
            value=${codigo} onInput=${(e) => setCodigo(e.target.value.toUpperCase())} />
        </div>
        <div class="campo">
          <label for="name">Tu nombre</label>
          <input id="name" class="entrada" autocomplete="given-name" placeholder="Como te conoce tu profe" maxlength="40"
            value=${nombre} onInput=${(e) => setNombre(e.target.value)} />
          <span class="ayuda">Nombre y apellido, para que tu profe te reconozca.</span>
        </div>
        ${err && html`<p class="aviso-urgente error" role="alert" style="margin:0">${err}</p>`}
      </div>
      <div style="flex:1"></div>
      <button class="btn" type="submit" disabled=${!puede || ocupado || !enLineaAhora}>
        ${!enLineaAhora ? 'Necesitas internet para entrar' : ocupado ? 'Enviando…' : 'Pedir entrar'}
      </button>
      <${Privacidad} />
      <a class="enlace-texto" style="align-self:center;display:flex;align-items:center" href="#/">Soy profe</a>
    </main>
  </form>`;
}

// ---------------- Esperando que el profe acepte ----------------
export function Espera({ claseId }) {
  const [m, setM] = useState(null);
  useEffect(() => {
    let vivo = true;
    const mirar = async () => {
      const { data } = await sb.from('miembros').select('nombre,estado,clases(nombre,color,codigo)').eq('clase_id', claseId).maybeSingle();
      if (!vivo) return;
      if (data) setM(data);
      if (data?.estado === 'aceptado') {
        toast('¡Ya estás en la clase!'); localStorage.setItem('claseAlumno', claseId);
        const despues = sessionStorage.getItem('despues'); sessionStorage.removeItem('despues');
        ir(despues || '/alumno/tareas');
      }
    };
    mirar();
    const t = setInterval(() => document.visibilityState === 'visible' && mirar(), 8000);
    return () => { vivo = false; clearInterval(t); };
  }, [claseId]);
  if (!m) return html`<${Cargando} />`;
  const clase = m.clases;
  if (m.estado === 'rechazado' || !clase) {
    return html`<div class="pantalla"><main class="centro">
      <h1 style="font-size:26px">Tu profe no te aceptó</h1>
      <p>Si es un error, avísale a tu profe y vuelve a pedir entrar.</p>
      <a class="btn" style="max-width:320px" href="#/entrar">Volver a intentar</a>
    </main></div>`;
  }
  return html`<div class="pantalla" style=${estiloClase(clase.color)}>
    <main role="status" class="centro" style="gap:20px">
      <div class="puntos" aria-hidden="true"><span></span><span></span><span></span></div>
      <span class="chip-clase"><span class="ini" aria-hidden="true">${clase.nombre[0]}</span>${clase.nombre}</span>
      <h1>Ya casi, ${primerNombre(m.nombre)}</h1>
      <p>Tu profe tiene que aceptarte en <strong style="color:#13201F;white-space:nowrap">${clase.codigo}</strong>. Puedes cerrar la app: cuando vuelvas, verás tus tareas.</p>
      <a class="enlace-texto" href="#/entrar">Me equivoqué de código</a>
    </main>
  </div>`;
}


// ---------------- Mis clases (alumno): cuadros como en Classroom, sin botón para agregar ----------------
export function MisClasesAlumno() {
  const enLineaAhora = useEnLinea();
  const [st, recargar] = useCarga(() => conCache('clasesAlumno', async () => {
    const membresias = await q(sb.from('miembros').select('clase_id,nombre,estado,clases(id,nombre,color)').neq('estado', 'rechazado').order('creado_en'));
    const ids = membresias.filter((m) => m.estado === 'aceptado').map((m) => m.clase_id);
    const [items, entregas] = ids.length ? await Promise.all([
      q(sb.from('items').select('id,clase_id,vence').eq('tipo', 'tarea').in('clase_id', ids)),
      q(sb.from('entregas').select('item_id').in('clase_id', ids)),
    ]) : [[], []];
    return { membresias: membresias.filter((m) => m.clases), items, entregas };
  }));
  const [busca, setBusca] = useState('');
  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} reintentar=${() => recargar()} />`;
  const { membresias, items, entregas } = st.datos;
  const visibles = membresias.filter((m) => coincide(m.clases.nombre, busca));
  if (!membresias.length) { location.replace('#/entrar'); return null; }
  const hechas = new Set(entregas.map((e) => e.item_id));
  const abrir = (m) => {
    if (m.estado === 'pendiente') { ir('/espera/' + m.clase_id); return; }
    localStorage.setItem('claseAlumno', m.clase_id);
    ir('/alumno/tareas');
  };
  return html`<div class="pantalla">
    <header class="cab-inicio">
      <img src="./icono.svg" alt="" width="36" height="36" class="logo-chico" />
      <h1>Mis clases</h1>
    </header>
    ${(!enLineaAhora || st.guardadoEn) && html`<${SinRed} guardadoEn=${st.guardadoEn} texto="Puedes abrir tus clases y preparar entregas." />`}
    <main class="cuerpo cuadros">
      <${Buscador} valor=${busca} cambiar=${setBusca} />
      ${visibles.length === 0 && html`<p class="sin-resultados">No hay clases con «${busca}».</p>`}
      ${visibles.map((m) => {
        const k = color(m.clases.color);
        const pend = items.filter((t) => t.clase_id === m.clase_id && !hechas.has(t.id));
        const urg = pend.some((t) => urgente(t.vence));
        return html`<button key=${m.clase_id} class="cuadro-clase" onClick=${() => abrir(m)} aria-label=${`Abrir ${m.clases.nombre}`}>
          <span class="banda" style=${`background:${k.hex}`}>
            <span class="nom">${m.clases.nombre}</span>
            <span class="sub">Como ${m.nombre}</span>
            <span class="letra" aria-hidden="true">${m.clases.nombre[0]}</span>
          </span>
          <span class="pie-cuadro">
            ${m.estado === 'pendiente'
              ? html`<span class="estado">Esperando que tu profe te acepte</span>`
              : pend.length
                ? html`<span class=${'estado' + (urg ? ' urgente' : '')}>${pend.length} ${pend.length === 1 ? 'tarea por entregar' : 'tareas por entregar'}</span>`
                : html`<span class="estado ok">${I.ok({ size: 16, stroke: k.hex })} Todo al día</span>`}
          </span>
        </button>`;
      })}
      <a class="enlace-texto" style="grid-column:1/-1;justify-self:center;display:flex;align-items:center" href="#/entrar">¿Te dieron otro código? Entra aquí</a>
    </main>
  </div>`;
}

// ---------------- Mis tareas ----------------
async function cargarAlumno() {
  const membresias = await q(sb.from('miembros').select('clase_id,nombre,estado,clases(id,nombre,color)').neq('estado', 'rechazado'));
  const aceptadas = membresias.filter((m) => m.estado === 'aceptado' && m.clases);
  let actual = localStorage.getItem('claseAlumno');
  if (!aceptadas.some((m) => m.clase_id === actual)) actual = aceptadas[0]?.clase_id || null;
  if (!actual) return { membresias, aceptadas, actual: null, items: [], entregas: [] };
  const [items, entregas] = await Promise.all([
    q(sb.from('items').select('*').eq('clase_id', actual).order('vence', { ascending: true, nullsFirst: false }).order('creado_en', { ascending: false })),
    q(sb.from('entregas').select('item_id,tipo,entregada_en,revisada_en').eq('clase_id', actual)),
  ]);
  return { membresias, aceptadas, actual, items, entregas };
}

export function MisTareas() {
  const enLineaAhora = useEnLinea();
  const [st, recargar] = useCarga(() => conCache('alumno:' + (localStorage.getItem('claseAlumno') || ''), cargarAlumno));
  const [cola, setCola] = useState(leerCola());

  useEffect(() => {
    const enviar = async () => {
      if (!leerCola().length) return;
      const n = await vaciarCola();
      setCola(leerCola());
      if (n) { toast(n === 1 ? 'Tu entrega guardada se envió' : `Se enviaron ${n} entregas guardadas`); recargar(true); }
    };
    enviar();
    addEventListener('online', enviar);
    return () => removeEventListener('online', enviar);
  }, []);

  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} reintentar=${() => recargar()} />`;
  const { membresias, aceptadas, actual, items, entregas } = st.datos;
  if (!actual) {
    const pend = membresias.find((m) => m.estado === 'pendiente');
    location.replace(pend ? '#/espera/' + pend.clase_id : '#/entrar');
    return null;
  }
  const yo = aceptadas.find((m) => m.clase_id === actual);
  const clase = yo.clases;
  const offline = !!st.guardadoEn || !enLineaAhora;
  const entregado = Object.fromEntries(entregas.map((e) => [e.item_id, e]));
  const enCola = Object.fromEntries(cola.map((e) => [e.itemId, e]));
  const tareas = items.filter((i) => i.tipo === 'tarea');
  const porEntregar = tareas.filter((t) => !entregado[t.id]);
  const hechas = tareas.filter((t) => entregado[t.id]);
  const materiales = items.filter((i) => i.tipo === 'material');
  const pct = tareas.length ? Math.round((hechas.length / tareas.length) * 100) : 0;
  const animo = !tareas.length ? '' : hechas.length === tareas.length ? '¡Todo al día!' : pct >= 50 ? '¡Vas bien!' : '¡Tú puedes!';

  const abrir = (i) => !i.url || i.descripcion || i.foto_path
    ? html`<a class="btn-chico borde" href=${(i.tipo === 'tarea' ? '#/entregar/' : '#/material/') + i.id}>Ver</a>`
    : offline
    ? html`<button class="btn-chico borde" disabled>Abrir: sin internet</button>`
    : html`<a class="btn-chico borde" href=${i.url} target="_blank" rel="noopener">${I.abrir()} Abrir</a>`;

  return html`<div class="pantalla" style=${estiloClase(clase.color)}>
    <header class="cab-alumno">
      <div style="display:flex;flex-direction:column;gap:6px">
        <span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;color:#4B5A58">
          <a class="volver" style="width:40px;height:40px;margin-left:-10px" aria-label="Volver a mis clases" href="#/alumno">${I.atras()}</a>
          <span class="chip-clase"><span class="ini" aria-hidden="true">${clase.nombre[0]}</span>${clase.nombre}</span>
          Hola, ${primerNombre(yo.nombre)}
        </span>
        <h1>Mis tareas</h1>
      </div>
      ${tareas.length > 0 && html`<div style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;font-size:14px">
          <span><strong style="font-size:16px">${hechas.length} de ${tareas.length}</strong> entregadas</span>
          <span style="color:var(--clase);font-weight:600">${animo}</span>
        </div>
        <div class="progreso" role="progressbar" aria-label="Tareas entregadas" aria-valuenow=${hechas.length} aria-valuemin="0" aria-valuemax=${tareas.length}><div style=${`width:${pct}%`}></div></div>
      </div>`}
    </header>
    ${offline && html`<${SinRed} guardadoEn=${st.guardadoEn} texto="Puedes preparar tu entrega: se enviará sola cuando vuelva la conexión." />`}
    <main class="cuerpo lista">
      ${items.length === 0 && html`<div class="vacio"><strong>Todavía no hay nada</strong><span>Cuando tu profe publique tareas o material, aparecerán aquí.</span></div>`}
      ${porEntregar.length > 0 && html`<h2 class="seccion-titulo">Por entregar</h2>`}
      ${porEntregar.map((t) => {
        const u = urgente(t.vence);
        const guardada = enCola[t.id];
        return html`<article key=${t.id} class=${'tarea-alumno' + (u ? ' urgente' : '')}>
          <div style="display:flex;flex-direction:column;gap:4px">
            <span style=${`font-size:13px;font-weight:600;color:${u ? '#C2410C' : '#4B5A58'}`}>${textoVence(t.vence)}</span>
            <span style="font-size:17px;font-weight:700;overflow-wrap:anywhere">${t.titulo}</span>
            <span style="font-size:13px;color:#4B5A58">${fuenteItem(t)}</span>
            ${guardada && html`<span style="font-size:13px;color:#334155;font-weight:600">Entrega guardada: se enviará al volver la conexión</span>`}
          </div>
          <div class="dos">
            ${abrir(t)}
            <a class="btn-chico" style="background:var(--clase)" href=${'#/entregar/' + t.id}>${guardada ? 'Cambiar' : 'Entregar'}</a>
          </div>
        </article>`;
      })}
      ${materiales.length > 0 && html`<h2 class="seccion-titulo">Material</h2>`}
      ${materiales.map((m) => html`<div key=${m.id} class="tarjeta">
        <div class="info"><span class="titulo">${m.titulo}</span><span class="meta">${fuenteItem(m)} · ${diaCorto(m.creado_en)}</span></div>
        ${abrir(m)}
      </div>`)}
      ${hechas.length > 0 && html`<h2 class="seccion-titulo">Entregadas</h2>`}
      ${hechas.map((t) => html`<a key=${t.id} class="hecha" style="text-decoration:none;color:inherit" href=${'#/entregar/' + t.id}>
        <span class="check" aria-hidden="true">${I.ok({ size: 18, stroke: '#fff' })}</span>
        <span style="flex:1;display:flex;flex-direction:column;gap:2px;min-width:0">
          <span style="font-size:15px;font-weight:600">${t.titulo}</span>
          <span style="font-size:13px;color:#4B5A58">Entregado ${cuando(entregado[t.id].entregada_en)}</span>
        </span>
        ${entregado[t.id].revisada_en && html`<span class="sello-revisado">Revisado</span>`}
        ${I.sig()}
      </a>`)}
    </main>
  </div>`;
}

// ---------------- Entregar tarea ----------------
export function Entregar({ itemId }) {
  const enLineaAhora = useEnLinea();
  const [modo, setModo] = useState(null); // foto | enlace
  const [foto, setFoto] = useState(null); // { blob, url }
  const [enlace, setEnlace] = useState('');
  const [listo, setListo] = useState(null); // 'enviado' | 'guardado'
  const [ocupado, setOcupado] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const archivo = useRef(null);
  const [st] = useCarga(() => conCache('entregar:' + itemId, async () => {
    const item = await q(sb.from('items').select('*, clases(nombre,color)').eq('id', itemId).single());
    const [{ data: mia }, coment] = await Promise.all([
      sb.from('entregas').select('tipo,url,entregada_en,revisada_en').eq('item_id', itemId).maybeSingle(),
      sb.from('comentarios').select('id', { count: 'exact', head: true }).eq('item_id', itemId),
    ]);
    return { item, mia, comentarios: coment.count || 0 };
  }), [itemId]);

  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} />`;
  const { item, mia, comentarios } = st.datos;
  const clase = item.clases;

  const elegirFoto = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setProcesando(true);
    try {
      const blob = await comprimirFoto(f);
      setFoto({ blob, url: URL.createObjectURL(blob) });
      setModo('foto');
    } catch { toast('No se pudo leer la foto. Prueba otra vez.'); }
    finally { setProcesando(false); }
  };
  const url = normalizarUrl(enlace);
  const puede = (modo === 'foto' && foto) || (modo === 'enlace' && urlValida(url));

  const entregar = async () => {
    setOcupado(true);
    const datos = { itemId, claseId: item.clase_id, tipo: modo, url: modo === 'enlace' ? url : null };
    const guardar = async () => {
      encolar({ ...datos, foto: modo === 'foto' ? await aDataUrl(foto.blob) : null });
      setListo('guardado');
    };
    try {
      if (!enLinea()) { await guardar(); return; }
      await enviarEntrega({ ...datos, foto: foto?.blob });
      setListo('enviado');
    } catch (e) {
      if (esErrorDeRed(e)) await guardar();
      else toast('No se pudo entregar: ' + (e.message || e));
    } finally { setOcupado(false); }
  };

  if (listo) {
    return html`<div class="pantalla" style=${estiloClase(clase.color)}>
      <main role="status" class="centro" style="gap:20px">
        <span class="circulo-ok" aria-hidden="true" style=${listo === 'guardado' ? 'background:#334155' : ''}>${I.ok({ size: 48, stroke: '#fff' })}</span>
        <h1>${listo === 'enviado' ? '¡Entregado!' : 'Entrega guardada'}</h1>
        <p>${listo === 'enviado'
          ? html`Tu profe de ${clase.nombre} ya puede ver «${item.titulo}».`
          : 'No hay internet ahora. Se enviará sola cuando vuelva la conexión; abre la app de nuevo cuando tengas señal.'}</p>
        <a class="btn" style="max-width:320px;background:var(--clase)" href="#/alumno/tareas">Volver a mis tareas</a>
      </main>
    </div>`;
  }

  return html`<div class="pantalla" style=${estiloClase(clase.color)}>
    <${Cabecera} titulo="Entregar tarea" volverA="/alumno/tareas" />
    ${(!enLineaAhora || st.guardadoEn) && html`<${SinRed} texto="Prepara tu entrega: se enviará sola cuando vuelva la conexión." />`}
    <main class="cuerpo" style="gap:28px;padding-top:20px">
      <section class="paso">
        <div class="paso-cab"><span class="num" style="background:var(--clase)" aria-hidden="true">1</span><h2>Mira la tarea</h2></div>
        <div class="tarjeta" style="flex-direction:column;align-items:stretch">
          <div class="info">
            <span class="titulo" style="font-size:17px">${item.titulo}</span>
            <span class=${'meta' + (urgente(item.vence) ? ' urgente' : '')}>${textoVence(item.vence)}</span>
          </div>
          <${DetalleActividad} item=${item} sinRed=${!enLineaAhora} />
        </div>
        <a class="enlace-texto" style="align-self:flex-start;display:flex;align-items:center;gap:6px;padding:0 4px" href=${'#/c/' + item.id}>
          ${I.chat()} ${comentarios ? `${comentarios} ${comentarios === 1 ? 'comentario' : 'comentarios'} · ` : ''}¿Tienes una duda?
        </a>
        ${mia && html`<div class="aviso-ok"><span class="d">Ya entregaste ${cuando(mia.entregada_en)} (${mia.tipo === 'foto' ? 'foto' : 'enlace'}).${mia.revisada_en ? ' Tu profe ya la revisó.' : ''} Si entregas otra vez, se reemplaza.</span></div>`}
      </section>

      <section class="paso">
        <div class="paso-cab"><span class="num" style="background:var(--clase)" aria-hidden="true">2</span><h2>Entrega tu trabajo</h2></div>
        <div class="opciones" role="radiogroup" aria-label="Cómo entregar">
          <button class="opcion centro" role="radio" aria-checked=${modo === 'foto' ? 'true' : 'false'} onClick=${() => archivo.current.click()}>
            ${I.camara()}<span class="t">${procesando ? 'Preparando…' : 'Tomar foto'}</span>
          </button>
          <button class="opcion centro" role="radio" aria-checked=${modo === 'enlace' ? 'true' : 'false'} onClick=${() => { setModo('enlace'); setTimeout(() => document.getElementById('entrega')?.focus(), 50); }}>
            ${I.enlace()}<span class="t">Pegar enlace</span>
          </button>
        </div>
        <input ref=${archivo} class="solo-lector" type="file" accept="image/*" capture="environment" tabindex="-1" aria-hidden="true" onChange=${elegirFoto} />
        ${modo === 'foto' && foto && html`<div class="foto-prev">
          <img src=${foto.url} alt="Tu foto" />
          <div style="flex:1;display:flex;flex-direction:column;gap:2px">
            <span style="font-size:15px;font-weight:600">Foto lista</span>
            <span class="ayuda">Baja calidad · ${kb(foto.blob.size)}, gasta pocos datos</span>
          </div>
          <button class="btn-chico borde" onClick=${() => archivo.current.click()}>Otra</button>
        </div>`}
        ${modo === 'enlace' && html`<div class="campo">
          <label for="entrega" style="font-size:14px;font-weight:500;color:#4B5A58">Enlace a tu trabajo (Drive, Docs, YouTube…)</label>
          <input id="entrega" class="entrada" style="font-size:16px" type="url" inputmode="url" placeholder="https://" value=${enlace} onInput=${(e) => setEnlace(e.target.value)} />
          ${enlace && !urlValida(url) && html`<span class="ayuda">Ese enlace no parece completo.</span>`}
          ${urlValida(url) && /(drive|docs)\.google\.com/.test(url) && html`<span class="ayuda">Revisa que en Drive diga «Cualquier persona con el enlace» para que tu profe lo pueda abrir.</span>`}
        </div>`}
        ${!modo && html`<span class="ayuda">Elige cómo quieres entregar.</span>`}
      </section>
    </main>
    <footer class="pie">
      <button class="btn" style="background:${puede ? 'var(--clase)' : ''}" disabled=${!puede || ocupado} onClick=${entregar}>
        ${ocupado ? 'Enviando…' : enLineaAhora ? 'Entregar' : 'Guardar y enviar después'}
      </button>
    </footer>
  </div>`;
}

// ---------------- Comentarios (un hilo por tarea, visible para toda la clase) ----------------
export function Comentarios({ itemId, esProfe }) {
  const enLineaAhora = useEnLinea();
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [yo, setYo] = useState(null);
  const fin = useRef(null);
  const [st, recargar] = useCarga(() => conCache('coment:' + itemId, async () => {
    const [item, msgs] = await Promise.all([
      q(sb.from('items').select('id,titulo,clase_id,clases(color)').eq('id', itemId).single()),
      q(sb.from('comentarios').select('*').eq('item_id', itemId).order('creado_en')),
    ]);
    return { item, msgs };
  }), [itemId]);

  useEffect(() => { sb.auth.getUser().then(({ data }) => setYo(data.user?.id)); }, []);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && recargar(true), 15000);
    return () => clearInterval(t);
  }, [itemId]);
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }); }, [st.datos?.msgs?.length]);

  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} />`;
  const { item, msgs } = st.datos;
  const volver = esProfe ? '/profe/t/' + itemId : '/entregar/' + itemId;

  const enviar = async (e) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    setOcupado(true);
    const { error } = await sb.from('comentarios').insert({ item_id: itemId, clase_id: item.clase_id, texto: t });
    setOcupado(false);
    if (error) { toast(esErrorDeRed(error) ? 'Sin conexión: no se envió' : 'No se pudo enviar'); return; }
    setTexto('');
    recargar(true);
  };

  return html`<div class="pantalla" style=${estiloClase(item.clases?.color)}>
    <${Cabecera} pre="Comentarios · Tarea" titulo=${item.titulo} volverA=${volver} />
    <div class="publico">Lo ven ${esProfe ? 'tú y toda la clase' : 'tu profe y toda la clase'}. No hay mensajes privados.</div>
    <main class="globos" aria-live="polite">
      ${msgs.length === 0 && html`<div class="vacio"><span>Nadie ha comentado todavía. ${esProfe ? 'Escribe una aclaración para la clase.' : '¿Tienes una duda? Pregúntala aquí.'}</span></div>`}
      ${msgs.map((m) => {
        const mio = m.autor_id === yo;
        return html`<div key=${m.id} class=${'globo' + (mio ? ' mio' : m.es_profe ? ' profe' : '')}>
          <span class="q">${mio ? 'Tú' : m.autor_nombre} · ${cuando(m.creado_en)}</span>
          <div class="txt">${m.texto}</div>
        </div>`;
      })}
      <div ref=${fin}></div>
    </main>
    <form class="pie" onSubmit=${enviar}>
      <label for="msg" class="solo-lector">Escribe un comentario</label>
      <div class="escribir">
        <input id="msg" class="entrada" maxlength="500" autocomplete="off" placeholder=${enLineaAhora ? (esProfe ? 'Escribe a la clase…' : 'Escribe tu duda…') : 'Sin internet'}
          disabled=${!enLineaAhora} value=${texto} onInput=${(e) => setTexto(e.target.value)} />
        <button class="enviar" type="submit" aria-label="Enviar comentario" disabled=${!texto.trim() || ocupado || !enLineaAhora}>${I.enviar()}</button>
      </div>
    </form>
  </div>`;
}

// ---------------- Ver material (texto, foto de la pizarra o enlace) ----------------
export function VerMaterial({ itemId }) {
  const enLineaAhora = useEnLinea();
  const [st] = useCarga(() => conCache('material:' + itemId, () => q(sb.from('items').select('*, clases(nombre,color)').eq('id', itemId).single())), [itemId]);
  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} />`;
  const item = st.datos;
  return html`<div class="pantalla" style=${estiloClase(item.clases?.color)}>
    <${Cabecera} pre=${`Material · ${item.clases?.nombre || ''}`} titulo=${item.titulo} volverA="/alumno/tareas" />
    <main class="cuerpo" style="gap:16px;padding-top:20px">
      <span class="ayuda">Publicado ${diaCorto(item.creado_en)}</span>
      <${DetalleActividad} item=${item} sinRed=${!enLineaAhora} />
    </main>
  </div>`;
}
