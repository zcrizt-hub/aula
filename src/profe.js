import { useEffect, useRef, useState } from 'preact/hooks';
import {
  sb, q, ir, conCache, color, COLORES, iniciales, primerNombre, textoVence, urgente, diaCorto, cuando,
  copiar, whatsapp, enlaceApp, fuenteDe, urlValida, normalizarUrl, revisarEnlace,
  sumarDias, proximoViernes, hoyISO, diasHasta, enLinea, comprimirFoto, kb, enlaceActividad, mensajeAviso,
} from './lib.js';
import { html, I, Cabecera, SinRed, Cargando, Fallo, estiloClase, toast, useEnLinea, useCarga, DetalleActividad, Buscador, coincide } from './ui.js';

const textoProblema = { drive_privado: 'Drive privado · tus alumnos no lo pueden abrir', no_abre: 'No abre · revisa el enlace' };
const mensajeCodigo = (c) =>
  `Entra a mi clase «${c.nombre}». Abre este enlace y escribe tu nombre: ${enlaceApp()}#/entrar?codigo=${c.codigo}\n(Código: ${c.codigo})`;
const DIAS_VIEJA = 21; // una tarea vencida hace más de 3 semanas se propone limpiar
const esVieja = (i) => (i.tipo === 'tarea' ? i.vence && diasHasta(i.vence) < -DIAS_VIEJA : Date.now() - new Date(i.creado_en) > 60 * 86400000);
const fuenteItem = (i) => (i.url ? i.fuente || fuenteDe(i.url) : i.foto_path ? 'Foto' : 'Texto');

async function quitarArchivos(bucket, rutas) {
  for (let i = 0; i < rutas.length; i += 100) {
    const { error } = await sb.storage.from(bucket).remove(rutas.slice(i, i + 100));
    if (error) throw error;
  }
}

// Borra actividades y también las fotos (entregas y material), para liberar espacio.
export async function eliminarItems(ids) {
  if (!ids.length) return 0;
  const [fotos, items] = await Promise.all([
    q(sb.from('entregas').select('foto_path').in('item_id', ids).not('foto_path', 'is', null)),
    q(sb.from('items').select('foto_path').in('id', ids).not('foto_path', 'is', null)),
  ]);
  await quitarArchivos('entregas', fotos.map((f) => f.foto_path));
  await quitarArchivos('material', items.map((f) => f.foto_path));
  await q(sb.from('items').delete().in('id', ids));
  return fotos.length;
}

// Borra una clase completa con todas sus actividades, entregas y fotos.
export async function eliminarClase(claseId) {
  const items = await q(sb.from('items').select('id').eq('clase_id', claseId));
  await eliminarItems(items.map((i) => i.id));
  await q(sb.from('clases').delete().eq('id', claseId));
}

function Confirmar({ titulo, lista, texto, boton, cancelar, confirmar, ocupado }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && !ocupado && cancelar();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [ocupado]);
  return html`<div>
    <button class="hoja-fondo" aria-label="Cancelar" onClick=${() => !ocupado && cancelar()}></button>
    <section class="hoja dialogo" role="alertdialog" aria-modal="true" aria-labelledby="conf-t" aria-describedby="conf-d">
      <h2 id="conf-t">${titulo}</h2>
      ${lista && lista.length > 1 && html`<ul class="conf-lista">${lista.slice(0, 5).map((t, n) => html`<li key=${n}>${t}</li>`)}${lista.length > 5 && html`<li>y ${lista.length - 5} más</li>`}</ul>`}
      <p id="conf-d" class="ayuda" style="margin:0 4px;font-size:15px">${texto}</p>
      <button class="btn urgente" style="margin-top:8px" disabled=${ocupado} onClick=${confirmar}>${ocupado ? 'Eliminando…' : boton}</button>
      <button class="btn secundario" disabled=${ocupado} onClick=${cancelar}>Cancelar</button>
    </section>
  </div>`;
}

function ConfirmarEliminar({ items, porItem, cancelar, confirmar, ocupado }) {
  const entregas = items.reduce((n, i) => n + (porItem[i.id] || 0), 0);
  const uno = items.length === 1;
  const texto = (entregas === 1 ? 'También se borra la entrega que ya hizo un alumno, con su foto y los comentarios. '
    : entregas > 1 ? `También se borran las ${entregas} entregas de tus alumnos, con sus fotos y los comentarios. `
    : 'También se borran sus comentarios. ') + `Tus alumnos ya no ${uno ? 'la' : 'las'} verán. Esto no se puede deshacer.`;
  return html`<${Confirmar} titulo=${uno ? `¿Eliminar «${items[0].titulo}»?` : `¿Eliminar ${items.length} actividades?`}
    lista=${items.map((i) => i.titulo)} texto=${texto} boton="Sí, eliminar" cancelar=${cancelar} confirmar=${confirmar} ocupado=${ocupado} />`;
}

// ---------------- Cuenta del profe ----------------
export function CuentaProfe() {
  const [modo, setModo] = useState('crear'); // crear | entrar | olvido
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setMsg(null); setOcupado(true);
    try {
      if (modo === 'olvido') {
        const { error } = await sb.auth.resetPasswordForEmail(correo.trim(), { redirectTo: enlaceApp() });
        if (error) throw error;
        setMsg({ ok: true, t: 'Te enviamos un correo para crear una clave nueva.' });
      } else {
        // Si había una sesión de alumno en este teléfono, se cierra
        const { data: { session } } = await sb.auth.getSession();
        if (session?.user?.is_anonymous) await sb.auth.signOut({ scope: 'local' });
        const r = modo === 'crear'
          ? await sb.auth.signUp({ email: correo.trim(), password: clave })
          : await sb.auth.signInWithPassword({ email: correo.trim(), password: clave });
        if (r.error) throw r.error;
        if (!r.data.session) { setMsg({ ok: true, t: 'Revisa tu correo para confirmar la cuenta y luego entra.' }); setModo('entrar'); return; }
        ir('/profe');
      }
    } catch (err) {
      const m = String(err.message || err);
      setMsg({ ok: false, t:
        /Invalid login/i.test(m) ? 'El correo o la clave no coinciden.'
        : /already registered/i.test(m) ? 'Ese correo ya tiene cuenta. Toca «Ya tengo cuenta».'
        : /at least|weak/i.test(m) ? 'La clave debe tener al menos 8 caracteres.'
        : /rate limit/i.test(m) ? 'Demasiados intentos. Espera unos minutos.'
        : m });
    } finally { setOcupado(false); }
  };

  const titulos = { crear: 'Crea tu cuenta de profe', entrar: 'Entra a tu cuenta', olvido: 'Recupera tu clave' };
  return html`<div class="pantalla">
    <${Cabecera} titulo=${titulos[modo]} volverA="/" />
    <form style="display:flex;flex-direction:column;flex:1" onSubmit=${enviar}>
      <main class="cuerpo" style="padding:20px 16px;gap:18px">
        ${modo === 'crear' && html`<p class="ayuda" style="margin:0;font-size:15px">Solo los profes necesitan cuenta. Tus alumnos entran con el código de la clase y su nombre.</p>`}
        <div class="campo">
          <label for="correo">Tu correo</label>
          <input id="correo" class="entrada" type="email" autocomplete="email" inputmode="email" required value=${correo} onInput=${(e) => setCorreo(e.target.value)} />
        </div>
        ${modo !== 'olvido' && html`<div class="campo">
          <label for="clave">${modo === 'crear' ? 'Elige una clave' : 'Tu clave'}</label>
          <input id="clave" class="entrada" type="password" minlength="8" required autocomplete=${modo === 'crear' ? 'new-password' : 'current-password'} value=${clave} onInput=${(e) => setClave(e.target.value)} />
          ${modo === 'crear' && html`<span class="ayuda">Al menos 8 caracteres.</span>`}
        </div>`}
        ${msg && html`<p role=${msg.ok ? 'status' : 'alert'} class=${msg.ok ? 'aviso-ok' : 'error'} style="margin:0">${msg.t}</p>`}
        <div style="display:flex;flex-direction:column;align-items:center;gap:4px">
          ${modo !== 'entrar' && html`<button type="button" class="enlace-texto" onClick=${() => { setModo('entrar'); setMsg(null); }}>Ya tengo cuenta</button>`}
          ${modo !== 'crear' && html`<button type="button" class="enlace-texto" onClick=${() => { setModo('crear'); setMsg(null); }}>Crear una cuenta nueva</button>`}
          ${modo === 'entrar' && html`<button type="button" class="enlace-texto" onClick=${() => { setModo('olvido'); setMsg(null); }}>Olvidé mi clave</button>`}
        </div>
      </main>
      <footer class="pie">
        <button class="btn" type="submit" disabled=${ocupado}>
          ${ocupado ? 'Un momento…' : modo === 'crear' ? 'Crear cuenta' : modo === 'entrar' ? 'Entrar' : 'Enviarme un correo'}
        </button>
      </footer>
    </form>
  </div>`;
}

export function NuevaClave() {
  const [clave, setClave] = useState('');
  const [err, setErr] = useState('');
  const guardar = async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: clave });
    if (error) setErr(error.message); else { toast('Clave cambiada'); ir('/profe'); }
  };
  return html`<form class="pantalla" onSubmit=${guardar}>
    <${Cabecera} titulo="Nueva clave" volverA="/profe" />
    <main class="cuerpo">
      <div class="campo"><label for="nc">Escribe tu nueva clave</label>
        <input id="nc" class="entrada" type="password" minlength="8" required autocomplete="new-password" value=${clave} onInput=${(e) => setClave(e.target.value)} /></div>
      ${err && html`<p class="error" role="alert">${err}</p>`}
    </main>
    <footer class="pie"><button class="btn" type="submit">Guardar clave</button></footer>
  </form>`;
}

// ---------------- Mis clases (profe): cuadros como en Classroom, con + en la esquina ----------------
export function InicioProfe() {
  const enLineaAhora = useEnLinea();
  const [st, recargar] = useCarga(() => conCache('clases', () =>
    q(sb.from('clases').select('id,nombre,codigo,color,miembros(estado),items(tipo,problema)').order('creada_en'))));
  const [busca, setBusca] = useState('');
  useEffect(() => { if (st.datos && st.datos.length === 0) location.replace('#/profe/nueva?primera=1'); }, [st.datos]);
  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} reintentar=${() => recargar()} />`;
  const clases = st.datos.filter((c) => coincide(c.nombre, busca));
  const offline = !!st.guardadoEn || !enLineaAhora;
  const salir = async () => { await sb.auth.signOut(); localStorage.clear(); ir('/'); };
  const [menu, setMenu] = useState(false);
  return html`<div class="pantalla">
    <header class="cab-inicio">
      <img src="./icono.svg" alt="" width="36" height="36" class="logo-chico" />
      <h1>Mis clases</h1>
      <button class="boton-puntos" aria-label="Más opciones" aria-haspopup="menu" aria-expanded=${menu ? 'true' : 'false'} onClick=${() => setMenu(!menu)}>${I.puntos()}</button>
      ${menu && html`<button class="menu-fondo" aria-label="Cerrar menú" onClick=${() => setMenu(false)}></button>
        <div class="menu" role="menu">
          <a role="menuitem" href="#/profe/nueva">${I.mas({ size: 18 })} Crear clase</a>
          <button role="menuitem" onClick=${salir}>Cerrar sesión</button>
        </div>`}
    </header>
    ${offline
      ? html`<button class="boton-mas flotante" disabled aria-label="Crear clase: necesitas internet">${I.mas({ size: 28 })}</button>`
      : html`<a class="boton-mas flotante" href="#/profe/nueva" aria-label="Crear una clase nueva" title="Crear una clase nueva">${I.mas({ size: 28 })}</a>`}
    ${offline && html`<${SinRed} guardadoEn=${st.guardadoEn} texto="Para crear clases, espera a tener conexión." />`}
    <main class="cuerpo cuadros">
      <${Buscador} valor=${busca} cambiar=${setBusca} />
      ${clases.length === 0 && html`<p class="sin-resultados">No hay clases con «${busca}».</p>`}
      ${clases.map((c) => {
        const k = color(c.color);
        const alumnos = (c.miembros || []).filter((m) => m.estado === 'aceptado').length;
        const pendientes = (c.miembros || []).filter((m) => m.estado === 'pendiente').length;
        const tareas = (c.items || []).filter((i) => i.tipo === 'tarea').length;
        const rotos = (c.items || []).filter((i) => i.problema).length;
        return html`<a key=${c.id} class="cuadro-clase" href=${'#/profe/c/' + c.id}>
          <span class="banda" style=${`background:${k.hex}`}>
            <span class="nom">${c.nombre}</span>
            <span class="sub">Código ${c.codigo}</span>
            <span class="letra" aria-hidden="true">${c.nombre[0]}</span>
          </span>
          <span class="pie-cuadro">
            <span class="estado">${alumnos} ${alumnos === 1 ? 'alumno' : 'alumnos'} · ${tareas} ${tareas === 1 ? 'tarea' : 'tareas'}</span>
            ${pendientes > 0 && html`<span class="estado urgente">${pendientes === 1 ? '1 quiere entrar' : `${pendientes} quieren entrar`}</span>`}
            ${rotos > 0 && html`<span class="estado urgente">${rotos === 1 ? '1 enlace no abre' : `${rotos} enlaces no abren`}</span>`}
          </span>
        </a>`;
      })}
    </main>
  </div>`;
}

// ---------------- Mi clase ----------------
async function cargarClase(id) {
  const [clase, items, miembros, entregas] = await Promise.all([
    q(sb.from('clases').select('id,nombre,codigo,color').eq('id', id).maybeSingle()),
    q(sb.from('items').select('*').eq('clase_id', id).order('creado_en', { ascending: false })),
    q(sb.from('miembros').select('alumno_id,nombre,estado,creado_en').eq('clase_id', id).order('creado_en')),
    q(sb.from('entregas').select('item_id,revisada_en').eq('clase_id', id)),
  ]);
  return { clase, items, miembros, entregas };
}

export function MiClase({ id }) {
  const enLineaAhora = useEnLinea();
  const [st, recargar] = useCarga(() => conCache('clase:' + id, () => cargarClase(id)), [id]);
  const [hoja, setHoja] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [ocultos, setOcultos] = useState([]);
  const [seleccionando, setSeleccionando] = useState(false);
  const [elegidos, setElegidos] = useState([]);
  const [confirmar, setConfirmar] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [verVencidas, setVerVencidas] = useState(false);
  const revisados = useRef(false);
  const presion = useRef({ t: null, hecho: false });

  useEffect(() => { revisados.current = false; }, [id]);

  // Revisa en segundo plano los enlaces que hace días no se comprueban
  useEffect(() => {
    if (!st.datos || st.guardadoEn || revisados.current || !enLinea()) return;
    revisados.current = true;
    const viejos = st.datos.items.filter((i) => i.url && (!i.revisado_en || Date.now() - new Date(i.revisado_en) > 3 * 86400000)).slice(0, 5);
    if (!viejos.length) return;
    (async () => {
      let cambio = false;
      for (const it of viejos) {
        const r = await revisarEnlace(it.url);
        if (!r) continue;
        const problema = r.ok ? null : r.problema;
        await sb.from('items').update({ problema, revisado_en: new Date().toISOString() }).eq('id', it.id);
        if (problema !== it.problema) cambio = true;
      }
      if (cambio) recargar(true);
    })();
  }, [st.datos]);

  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} reintentar=${() => recargar()} />`;
  const { clase, items, miembros, entregas } = st.datos;
  if (!clase) { ir('/profe'); return null; }
  const offline = !!st.guardadoEn || !enLineaAhora;
  const k = color(clase.color);

  const aceptados = miembros.filter((m) => m.estado === 'aceptado');
  const pendientes = miembros.filter((m) => m.estado === 'pendiente' && !ocultos.includes(m.alumno_id));
  const rotos = items.filter((i) => i.problema);
  const porItem = {}, porRevisar = {};
  entregas.forEach((e) => {
    porItem[e.item_id] = (porItem[e.item_id] || 0) + 1;
    if (!e.revisada_en) porRevisar[e.item_id] = (porRevisar[e.item_id] || 0) + 1;
  });
  const tareas = items.filter((i) => i.tipo === 'tarea');
  const activas = tareas.filter((i) => !i.vence || diasHasta(i.vence) >= 0).sort((a, b) => (a.vence || '9').localeCompare(b.vence || '9'));
  const vencidas = tareas.filter((i) => i.vence && diasHasta(i.vence) < 0).sort((a, b) => b.vence.localeCompare(a.vence));
  const materiales = items.filter((i) => i.tipo === 'material');
  const viejas = items.filter(esVieja);
  const totalRevisar = Object.values(porRevisar).reduce((a, b) => a + b, 0);

  const decidir = async (m, estado) => {
    setOcultos((o) => [...o, m.alumno_id]);
    const { error } = await sb.from('miembros').update({ estado }).eq('clase_id', id).eq('alumno_id', m.alumno_id);
    if (error) { toast('No se pudo guardar. Revisa tu conexión.'); setOcultos((o) => o.filter((x) => x !== m.alumno_id)); return; }
    toast(estado === 'aceptado' ? `${primerNombre(m.nombre)} ya está en la clase` : 'Solicitud rechazada');
    recargar(true);
  };
  const copiarCodigo = async () => {
    await copiar(clase.codigo);
    setCopiado(true); setTimeout(() => setCopiado(false), 1600);
  };
  const cambiarColor = async (c) => {
    await sb.from('clases').update({ color: c }).eq('id', id);
    recargar(true);
  };

  const alternar = (iid) => setElegidos((e) => (e.includes(iid) ? e.filter((x) => x !== iid) : [...e, iid]));
  const salirSeleccion = () => { setSeleccionando(false); setElegidos([]); setConfirmar(false); };
  const limpiar = () => { setSeleccionando(true); setElegidos(viejas.map((i) => i.id)); setVerVencidas(true); };
  const borrar = async () => {
    setBorrando(true);
    try {
      await eliminarItems(elegidos);
      toast(elegidos.length === 1 ? 'Actividad eliminada' : `${elegidos.length} actividades eliminadas`);
      salirSeleccion();
      recargar(true);
    } catch (e) {
      toast('No se pudo eliminar. Revisa tu conexión.');
    } finally { setBorrando(false); }
  };

  const empezarPresion = (iid) => {
    clearTimeout(presion.current.t);
    presion.current.hecho = false;
    presion.current.t = setTimeout(() => {
      presion.current.hecho = true;
      navigator.vibrate?.(30);
      setSeleccionando(true); setElegidos([iid]);
    }, 550);
  };
  const cortarPresion = () => clearTimeout(presion.current.t);
  const tarjeta = (i) => {
    const esTarea = i.tipo === 'tarea';
    const n = porItem[i.id] || 0, r = porRevisar[i.id] || 0;
    const todos = esTarea && aceptados.length > 0 && n >= aceptados.length;
    const meta = i.problema
      ? html`<span class="meta urgente">${textoProblema[i.problema]}</span>`
      : esTarea
        ? html`<span class="meta">${textoVence(i.vence)} · ${todos ? 'todos entregaron' : `${n} de ${aceptados.length} entregaron`}${r ? html` · <b class="por-revisar">${r} por revisar</b>` : ''}</span>`
        : html`<span class="meta">${fuenteItem(i)} · ${diaCorto(i.creado_en)}</span>`;
    const cuerpo = html`<div class="info">
        <span class=${'etiqueta ' + i.tipo}>${esTarea ? 'Tarea' : 'Material'}</span>
        <span class="titulo">${i.titulo}</span>
        ${meta}
      </div>`;
    if (seleccionando) {
      const sel = elegidos.includes(i.id);
      return html`<button key=${i.id} class=${'tarjeta' + (sel ? ' elegida' : '')} role="checkbox" aria-checked=${sel ? 'true' : 'false'} onClick=${() => alternar(i.id)}>
        <span class="casilla" aria-hidden="true">${sel && I.ok({ size: 16, stroke: '#fff' })}</span>${cuerpo}
      </button>`;
    }
    return html`<a key=${i.id} class=${'tarjeta' + (i.problema ? ' roto' : '')} href=${esTarea ? `#/profe/t/${i.id}` : `#/profe/c/${id}/actividad/${i.id}`}
      onPointerDown=${() => !offline && empezarPresion(i.id)} onPointerUp=${cortarPresion} onPointerLeave=${cortarPresion} onPointerCancel=${cortarPresion}
      onContextMenu=${(e) => { if (!offline) { e.preventDefault(); cortarPresion(); setSeleccionando(true); setElegidos((x) => (x.includes(i.id) ? x : [...x, i.id])); } }}
      onClick=${(e) => { if (presion.current.hecho) { e.preventDefault(); presion.current.hecho = false; } }}>
      ${cuerpo}${I.sig()}
    </a>`;
  };
  const vencidasVisibles = verVencidas ? vencidas : vencidas.slice(0, 2);

  return html`<div class="pantalla" style=${estiloClase(clase.color)}>
    ${seleccionando && html`<div class="barra-seleccion" role="toolbar" aria-label="Elegir actividades">
      <button class="boton-puntos" aria-label="Terminar de elegir" onClick=${salirSeleccion}>${I.cerrar()}</button>
      <span class="n">${elegidos.length ? `${elegidos.length} ${elegidos.length === 1 ? 'elegida' : 'elegidas'}` : 'Toca las que quieres eliminar'}</span>
      <button class="btn-chico borde" onClick=${() => { setElegidos(elegidos.length === items.length ? [] : items.map((i) => i.id)); setVerVencidas(true); }}>${elegidos.length === items.length ? 'Ninguna' : 'Todas'}</button>
    </div>`}
    <header class="cab-clase">
      <div class="fila-arriba">
        <a class="volver-clases" href="#/profe">${I.atras({ size: 18 })} Mis clases</a>
        <button class="boton-puntos" onClick=${() => setHoja(true)} aria-haspopup="dialog" aria-label="Ajustes de la clase" title="Ajustes de la clase">${I.puntos()}</button>
      </div>
      <h1 class="nombre-clase">${clase.nombre}</h1>
      <button class="codigo-btn" aria-label=${`Copiar código de clase ${clase.codigo}`} onClick=${copiarCodigo}>
        <span style="display:flex;flex-direction:column;gap:1px">
          <span class="l">Código de clase · ${aceptados.length} ${aceptados.length === 1 ? 'alumno' : 'alumnos'}</span>
          <span class="c">${clase.codigo}</span>
        </span>
        <span class="b">${I.copiar()} ${copiado ? '¡Copiado!' : 'Copiar'}</span>
      </button>
    </header>

    ${offline && html`<${SinRed} guardadoEn=${st.guardadoEn} texto="Para publicar o aceptar alumnos, espera a tener conexión." />`}

    <main class="cuerpo lista">
      ${!offline && pendientes.length > 0 && html`<section aria-label="Solicitudes para entrar" class="solicitudes">
        <span style="font-size:15px;font-weight:700">${pendientes.length === 1 ? '1 alumno quiere entrar' : `${pendientes.length} alumnos quieren entrar`}</span>
        ${pendientes.map((m) => html`<div class="persona" key=${m.alumno_id}>
          <span class="avatar" aria-hidden="true">${iniciales(m.nombre)}</span>
          <span class="n">${m.nombre}</span>
          <button class="btn-chico borde" style="padding:0 12px;font-size:14px" onClick=${() => decidir(m, 'rechazado')}>Rechazar</button>
          <button class="btn-chico" style="padding:0 14px;font-size:14px" onClick=${() => decidir(m, 'aceptado')}>Aceptar</button>
        </div>`)}
      </section>`}

      ${!offline && rotos.length > 0 && html`<div role="alert" class="aviso-urgente">
        ${I.roto({ size: 24 })}
        <div style="flex:1;display:flex;flex-direction:column;gap:2px;min-width:0">
          <span class="t">${rotos.length === 1 ? 'Un enlace no abre' : `${rotos.length} enlaces no abren`}</span>
          <span class="d">«${rotos[0].titulo}»: ${rotos[0].problema === 'drive_privado' ? 'el Drive es privado' : 'no se pudo abrir'}</span>
        </div>
        <a class="btn-chico urgente" href=${`#/profe/c/${id}/actividad/${rotos[0].id}`}>Arreglar</a>
      </div>`}

      ${!offline && !seleccionando && viejas.length > 0 && html`<div class="aviso-suave">
        <div style="flex:1;display:flex;flex-direction:column;gap:2px;min-width:0">
          <span class="t">${viejas.length === 1 ? '1 actividad vieja' : `${viejas.length} actividades viejas`}</span>
          <span class="d">Tareas vencidas hace más de 3 semanas. Bórralas para ahorrar espacio.</span>
        </div>
        <button class="btn-chico borde" onClick=${limpiar}>Limpiar</button>
      </div>`}

      ${items.length === 0 && html`<div class="vacio">
        <strong>Tu clase está lista</strong>
        <span>Pasa el código a tus alumnos y publica tu primera actividad: un texto, una foto de la pizarra o un enlace.</span>
        <a class="btn whatsapp" style="max-width:320px" href=${whatsapp(mensajeCodigo(clase))} target="_blank" rel="noopener">${I.whatsapp()} Enviar código por WhatsApp</a>
      </div>`}

      ${!seleccionando && !offline && totalRevisar > 0 && html`<span class="ayuda" style="margin:0 4px"><b class="por-revisar">${totalRevisar} ${totalRevisar === 1 ? 'entrega' : 'entregas'} por revisar</b></span>`}

      ${activas.length > 0 && html`<h2 class="seccion-titulo">Tareas por entregar</h2>`}
      ${activas.map(tarjeta)}
      ${materiales.length > 0 && html`<h2 class="seccion-titulo">Material</h2>`}
      ${materiales.map(tarjeta)}
      ${vencidas.length > 0 && html`<h2 class="seccion-titulo">Tareas vencidas</h2>`}
      ${vencidasVisibles.map(tarjeta)}
      ${vencidas.length > vencidasVisibles.length && html`<button class="enlace-texto" style="justify-self:start" onClick=${() => setVerVencidas(true)}>Ver las ${vencidas.length} vencidas</button>`}
    </main>

    <footer class="pie">
      ${seleccionando
        ? html`<button class="btn urgente" disabled=${!elegidos.length} onClick=${() => setConfirmar(true)}>${elegidos.length ? `Eliminar (${elegidos.length})` : 'Elige qué eliminar'}</button>`
        : offline
        ? html`<button class="btn" disabled>Nueva actividad: necesitas internet</button>`
        : html`<a class="btn" href=${`#/profe/c/${id}/actividad`}>${I.mas()} Nueva actividad</a>`}
    </footer>

    ${confirmar && html`<${ConfirmarEliminar} items=${items.filter((i) => elegidos.includes(i.id))} porItem=${porItem} ocupado=${borrando} cancelar=${() => setConfirmar(false)} confirmar=${borrar} />`}
    ${hoja && html`<${HojaAjustes} clase=${clase} items=${items} entregas=${entregas.length} alumnos=${aceptados.length} cerrar=${() => setHoja(false)} cambiarColor=${cambiarColor}
      elegir=${items.length && !offline ? () => { setHoja(false); setSeleccionando(true); } : null} />`}
  </div>`;
}

function HojaAjustes({ clase, items, entregas, alumnos, cerrar, cambiarColor, elegir }) {
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && !confirmar && cerrar();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [confirmar]);
  const borrar = async () => {
    setOcupado(true);
    try {
      await eliminarClase(clase.id);
      toast(`Clase «${clase.nombre}» eliminada`);
      ir('/profe');
    } catch {
      toast('No se pudo eliminar. Revisa tu conexión.');
      setOcupado(false);
    }
  };
  if (confirmar) {
    return html`<${Confirmar} titulo=${`¿Eliminar la clase «${clase.nombre}»?`}
      texto=${`Se borran ${items.length} ${items.length === 1 ? 'actividad' : 'actividades'}, ${entregas} ${entregas === 1 ? 'entrega' : 'entregas'} con sus fotos y los comentarios. Tus ${alumnos} alumnos dejarán de ver la clase. Esto no se puede deshacer.`}
      boton="Sí, eliminar la clase" ocupado=${ocupado} cancelar=${() => setConfirmar(false)} confirmar=${borrar} />`;
  }
  return html`<div>
    <button class="hoja-fondo" aria-label="Cerrar" onClick=${cerrar}></button>
    <section class="hoja" role="dialog" aria-modal="true" aria-label="Ajustes de la clase">
      <span class="asa" aria-hidden="true"></span>
      <h2>Ajustes de ${clase.nombre}</h2>
      <div class="caja-gris">
        <span style="font-size:14px;font-weight:600">Color</span>
        <div class="muestras" role="radiogroup" aria-label="Color de la clase">
          ${Object.entries(COLORES).map(([cid, k]) => html`<button key=${cid} role="radio" class="muestra" aria-checked=${clase.color === cid ? 'true' : 'false'} aria-label=${k.label}
            style=${`background:${k.hex};border-color:${clase.color === cid ? k.hex : 'transparent'}`} onClick=${() => cambiarColor(cid)}></button>`)}
        </div>
      </div>
      <a class="btn whatsapp" style="margin-top:6px;min-height:52px;font-size:16px" href=${whatsapp(mensajeCodigo(clase))} target="_blank" rel="noopener">${I.whatsapp()} Enviar código por WhatsApp</a>
      ${elegir && html`<button class="btn secundario" style="min-height:52px;font-size:16px" onClick=${elegir}>Elegir actividades para eliminar</button>
        <span class="ayuda" style="text-align:center;margin-top:-4px">También puedes mantener presionada una actividad.</span>`}
      <button class="btn secundario" style="min-height:52px;font-size:16px;border-color:#C2410C;color:#9A3412" onClick=${() => setConfirmar(true)}>Eliminar esta clase</button>
      <span class="ayuda" style="text-align:center">Útil al terminar el curso: borra todo y libera espacio.</span>
      <button class="enlace-texto" style="align-self:center" onClick=${cerrar}>Cerrar</button>
    </section>
  </div>`;
}

// ---------------- Crear clase ----------------
export function NuevaClase({ primera }) {
  const [nombre, setNombre] = useState('');
  const [col, setCol] = useState('teal');
  const [creada, setCreada] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [err, setErr] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ideas = ['Matemáticas', 'Inglés básico', 'Lenguaje', 'Ciencias'];
  const k = color(col);

  const crear = async () => {
    setErr(''); setOcupado(true);
    try {
      const c = await q(sb.rpc('crear_clase', { p_nombre: nombre.trim(), p_color: col }));
      localStorage.setItem('ultimaClase', c.id);
      setCreada(c);
    } catch (e) {
      setErr(/fetch/i.test(e.message) ? 'Sin conexión. Intenta otra vez.' : e.message);
    } finally { setOcupado(false); }
  };

  if (creada) {
    return html`<div class="pantalla" style=${estiloClase(creada.color)}>
      <main role="status" class="centro" style="gap:20px">
        <span class="circulo-ok" aria-hidden="true">${I.ok({ size: 48, stroke: '#fff' })}</span>
        <h1>¡Clase creada!</h1>
        <p>Pásales este código a tus alumnos de <strong style="color:#13201F">${creada.nombre}</strong> para que pidan entrar.</p>
        <button class="codigo-btn" style="max-width:340px;flex-direction:column;align-items:center;gap:4px;padding:14px" aria-label=${`Copiar código ${creada.codigo}`}
          onClick=${async () => { await copiar(creada.codigo); setCopiado(true); setTimeout(() => setCopiado(false), 1600); }}>
          <span class="l">Código de clase</span>
          <span class="c" style="font-size:30px">${creada.codigo}</span>
          <span style="font-size:14px;font-weight:600;color:var(--clase)">${copiado ? '¡Copiado!' : 'Toca para copiar'}</span>
        </button>
        <a class="btn whatsapp" style="max-width:340px" href=${whatsapp(mensajeCodigo(creada))} target="_blank" rel="noopener">${I.whatsapp()} Enviar por WhatsApp</a>
        <a class="btn secundario" style="max-width:340px" href=${'#/profe/c/' + creada.id}>Ir a la clase</a>
      </main>
    </div>`;
  }

  return html`<div class="pantalla">
    <${Cabecera} titulo=${primera ? 'Crea tu primera clase' : 'Crear otra clase'} volverA="/profe" />
    <main class="cuerpo" style="gap:24px;padding-top:20px">
      <div class="campo">
        <label for="cname">¿Cómo se llama la clase?</label>
        <input id="cname" class="entrada" maxlength="60" placeholder="Ej.: Inglés básico" value=${nombre} onInput=${(e) => setNombre(e.target.value)} />
        <span class="ayuda">Así la verán tus alumnos. Puedes cambiarla después.</span>
      </div>
      <div class="campo">
        <span class="label" style="font-size:13px;color:#4B5A58;font-weight:500">Ideas rápidas</span>
        <div class="chips">${ideas.map((i) => html`<button key=${i} class="chip" aria-pressed=${nombre === i ? 'true' : 'false'} onClick=${() => setNombre(i)}>${i}</button>`)}</div>
      </div>
      <div class="campo">
        <span class="label" id="colorlbl">Color de la clase</span>
        <div class="muestras" role="radiogroup" aria-labelledby="colorlbl">
          ${Object.entries(COLORES).map(([id, c]) => html`<button key=${id} role="radio" class="muestra" aria-checked=${col === id ? 'true' : 'false'} aria-label=${c.label}
            style=${`background:${c.hex};border-color:${col === id ? c.hex : 'transparent'}`} onClick=${() => setCol(id)}></button>`)}
        </div>
        <div class="clase-opcion" style=${`border-color:${k.hex};background:${k.tint};margin-top:6px`}>
          <span class="cuadro" aria-hidden="true" style=${`background:${k.hex}`}>${(nombre.trim() || 'C')[0].toUpperCase()}</span>
          <span style="display:flex;flex-direction:column;gap:2px">
            <span style="font-size:16px;font-weight:700">${nombre.trim() || 'Tu clase'}</span>
            <span style="font-size:13px;color:#4B5A58">Así se verá en tu lista de clases</span>
          </span>
        </div>
      </div>
      ${err && html`<p class="error" role="alert">${err}</p>`}
    </main>
    <footer class="pie">
      <button class="btn" disabled=${!nombre.trim() || ocupado} onClick=${crear}>${ocupado ? 'Creando…' : 'Crear clase'}</button>
    </footer>
  </div>`;
}

// ---------------- Nueva actividad o editar (texto, foto de la pizarra o enlace) ----------------
export function EditarActividad({ claseId, itemId }) {
  const editando = !!itemId;
  const enLineaAhora = useEnLinea();
  const [cargado, setCargado] = useState(!editando);
  const [clase, setClase] = useState(null);
  const [titulo, setTitulo] = useState('');
  const [tituloTocado, setTituloTocado] = useState(false);
  const [texto, setTexto] = useState('');
  const [conEnlace, setConEnlace] = useState(false);
  const [link, setLink] = useState('');
  const [rev, setRev] = useState({ estado: 'vacio' }); // vacio | revisando | ok | drive_privado | no_abre | sin_revisar
  const [publicarIgual, setPublicarIgual] = useState(false);
  const [foto, setFoto] = useState(null); // { blob?, url, path? }
  const [quitarFoto, setQuitarFoto] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [tipo, setTipo] = useState('tarea');
  const [vence, setVence] = useState(proximoViernes());
  const [rapida, setRapida] = useState('vie');
  const [ocupado, setOcupado] = useState(false);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const [publicada, setPublicada] = useState(null);
  const turno = useRef(0);
  const archivo = useRef(null);

  useEffect(() => {
    sb.from('clases').select('id,nombre,codigo,color').eq('id', claseId).single().then(({ data }) => setClase(data));
    if (!editando) return;
    (async () => {
      const it = await q(sb.from('items').select('*').eq('id', itemId).single());
      setTitulo(it.titulo); setTituloTocado(true); setTipo(it.tipo); setTexto(it.descripcion || '');
      if (it.vence) { setVence(it.vence); setRapida('otra'); }
      if (it.url) { setConEnlace(true); setLink(it.url); comprobar(it.url); }
      if (it.foto_path) {
        const { data } = await sb.storage.from('material').createSignedUrl(it.foto_path, 3600);
        setFoto({ url: data?.signedUrl, path: it.foto_path });
      }
      setCargado(true);
    })().catch(() => setCargado(true));
  }, [itemId]);

  const comprobar = async (u) => {
    const mio = ++turno.current;
    if (!urlValida(u)) { setRev({ estado: 'vacio' }); return; }
    setRev({ estado: 'revisando' }); setPublicarIgual(false);
    const r = await revisarEnlace(u);
    if (mio !== turno.current) return;
    if (!r) { setRev({ estado: 'sin_revisar', fuente: fuenteDe(u) }); return; }
    if (r.ok) {
      setRev({ estado: 'ok', fuente: r.fuente, titulo: r.titulo });
      if (r.titulo && !tituloTocado) setTitulo(r.titulo.slice(0, 120));
    } else setRev({ estado: r.problema, fuente: r.fuente });
  };
  const alCambiar = (v) => {
    setLink(v);
    clearTimeout(alCambiar.t);
    alCambiar.t = setTimeout(() => comprobar(normalizarUrl(v)), 500);
  };
  const pegar = async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (t) { setLink(t); comprobar(normalizarUrl(t)); }
    } catch { document.getElementById('link')?.focus(); toast('Mantén presionado el campo y elige «Pegar»'); }
  };
  const elegirFoto = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setProcesando(true);
    try {
      const blob = await comprimirFoto(f, 1600, 0.65);
      setFoto({ blob, url: URL.createObjectURL(blob) }); setQuitarFoto(false);
    } catch { toast('No se pudo leer la foto. Prueba otra vez.'); }
    finally { setProcesando(false); }
  };

  const url = conEnlace ? normalizarUrl(link) : '';
  const enlaceOk = !conEnlace || (!link.trim()) || (urlValida(url) && (rev.estado === 'ok' || rev.estado === 'sin_revisar' || (rev.estado === 'no_abre' && publicarIgual)));
  const hayContenido = titulo.trim().length > 0;
  const listo = hayContenido && enlaceOk && (tipo === 'material' || vence);
  const textoBloqueo = !titulo.trim() ? 'Escribe qué tienen que hacer'
    : rev.estado === 'drive_privado' ? 'Primero haz público el Drive'
    : rev.estado === 'revisando' ? 'Comprobando el enlace…'
    : conEnlace && link.trim() && !urlValida(url) ? 'Revisa el enlace' : 'Revisa el enlace';

  const publicar = async () => {
    setOcupado(true);
    try {
      const fila = {
        clase_id: claseId, tipo, titulo: titulo.trim(), descripcion: texto.trim() || null,
        url: url && urlValida(url) ? url : null,
        fuente: url && urlValida(url) ? rev.fuente || fuenteDe(url) : null,
        vence: tipo === 'tarea' ? vence : null,
        problema: url && rev.estado === 'no_abre' ? 'no_abre' : null,
        revisado_en: url && rev.estado !== 'sin_revisar' ? new Date().toISOString() : null,
      };
      const it = editando
        ? await q(sb.from('items').update(fila).eq('id', itemId).select().single())
        : await q(sb.from('items').insert(fila).select().single());
      const ruta = `${claseId}/${it.id}.jpg`;
      if (foto?.blob) {
        const { error } = await sb.storage.from('material').upload(ruta, foto.blob, { contentType: 'image/jpeg', upsert: true });
        if (error) throw error;
        await q(sb.from('items').update({ foto_path: ruta }).eq('id', it.id));
      } else if (quitarFoto && it.foto_path) {
        await sb.storage.from('material').remove([it.foto_path]);
        await q(sb.from('items').update({ foto_path: null }).eq('id', it.id));
      }
      if (editando) { toast('Cambios guardados'); ir(tipo === 'tarea' ? '/profe/t/' + itemId : '/profe/c/' + claseId); }
      else setPublicada(it);
    } catch (e) {
      toast('No se pudo guardar. Revisa tu conexión.');
    } finally { setOcupado(false); }
  };
  const quitar = async () => {
    if (!confirmarQuitar) { setConfirmarQuitar(true); return; }
    try { await eliminarItems([itemId]); } catch { toast('No se pudo eliminar'); return; }
    toast('Actividad eliminada');
    ir('/profe/c/' + claseId);
  };

  if (publicada && clase) {
    return html`<div class="pantalla" style=${estiloClase(clase.color)}>
      <main role="status" class="centro" style="gap:20px">
        <span class="circulo-ok" aria-hidden="true">${I.ok({ size: 48, stroke: '#fff' })}</span>
        <h1>¡Publicada!</h1>
        <p>«${publicada.titulo}» ya está en ${clase.nombre}${publicada.tipo === 'tarea' ? ` · ${textoVence(publicada.vence).toLowerCase()}` : ''}.</p>
        <a class="btn whatsapp" style="max-width:360px" href=${whatsapp(mensajeAviso(publicada, clase))} target="_blank" rel="noopener">${I.whatsapp()} Avisar al grupo</a>
        <span class="ayuda" style="max-width:320px">Se abre WhatsApp con un mensaje corto y un enlace directo a la actividad. Así no se pierde entre mensajes.</span>
        <a class="btn secundario" style="max-width:360px" href=${'#/profe/c/' + claseId}>Volver a la clase</a>
      </main>
    </div>`;
  }

  const fechas = [['man', 'Mañana', sumarDias(1)], ['vie', 'Viernes', proximoViernes()], ['sem', 'En 1 semana', sumarDias(7)]];
  if (!cargado) return html`<${Cargando} />`;
  return html`<div class="pantalla">
    <${Cabecera} titulo=${editando ? 'Editar actividad' : 'Nueva actividad'} pre=${clase?.nombre} volverA=${'/profe/c/' + claseId} />
    <main class="cuerpo" style="gap:28px;padding-top:20px">
      <section class="paso">
        <div class="paso-cab"><span class="num" aria-hidden="true">1</span><h2>¿Qué tienen que hacer?</h2></div>
        <div class="campo">
          <label for="titulo">Título</label>
          <input id="titulo" class="entrada" style="font-size:17px" maxlength="120" placeholder="Ej.: Página 34, ejercicios 1 al 5" value=${titulo}
            onInput=${(e) => { setTitulo(e.target.value); setTituloTocado(true); }} />
        </div>
        <div class="campo">
          <label for="texto">Instrucciones <span class="opcional">(opcional)</span></label>
          <textarea id="texto" class="entrada area" maxlength="2000" rows="3" placeholder="Detalles, materiales que necesitan, cómo entregar…" value=${texto} onInput=${(e) => setTexto(e.target.value)}></textarea>
        </div>
        <div class="campo">
          <span class="label">Agregar <span class="opcional">(opcional)</span></span>
          <div class="opciones">
            <button class="opcion centro" aria-pressed=${foto && !quitarFoto ? 'true' : 'false'} onClick=${() => archivo.current.click()}>
              ${I.camara()}<span class="t">${procesando ? 'Preparando…' : 'Foto'}</span><span class="d">De la pizarra o el libro</span>
            </button>
            <button class="opcion centro" aria-pressed=${conEnlace ? 'true' : 'false'} onClick=${() => { setConEnlace(true); setTimeout(() => document.getElementById('link')?.focus(), 50); }}>
              ${I.enlace()}<span class="t">Enlace</span><span class="d">YouTube, Drive, página</span>
            </button>
          </div>
          <input ref=${archivo} class="solo-lector" type="file" accept="image/*" tabindex="-1" aria-hidden="true" onChange=${elegirFoto} />
        </div>
        ${foto && !quitarFoto && html`<div class="foto-prev">
          <img src=${foto.url} alt="Foto de la actividad" />
          <div style="flex:1;display:flex;flex-direction:column;gap:2px">
            <span style="font-size:15px;font-weight:600">Foto lista</span>
            ${foto.blob && html`<span class="ayuda">${kb(foto.blob.size)}, gasta pocos datos</span>`}
          </div>
          <button class="btn-chico borde" onClick=${() => { setFoto(foto.path ? foto : null); setQuitarFoto(!!foto.path); }}>Quitar</button>
        </div>`}
        ${conEnlace && html`<div class="campo">
          <label for="link">Enlace</label>
          <div style="display:flex;gap:8px">
            <input id="link" class="entrada" style="font-size:16px" type="url" inputmode="url" autocomplete="off" placeholder="https://"
              value=${link} onInput=${(e) => alCambiar(e.target.value)} />
            ${navigator.clipboard?.readText && html`<button class="btn-chico borde" style="height:56px" onClick=${pegar}>Pegar</button>`}
          </div>
          ${rev.estado === 'vacio' && link.trim() && html`<span class="ayuda">Ese enlace no parece completo.</span>`}
          ${rev.estado === 'revisando' && html`<span class="ayuda" role="status">Comprobando que abre…</span>`}
          ${rev.estado === 'ok' && html`<div role="status" class="aviso-ok">
            <span class="check" style="background:#0F766E" aria-hidden="true">${I.ok({ size: 18, stroke: '#fff' })}</span>
            <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
              <span class="t">Abre bien</span>
              <span class="d">${rev.fuente}${rev.titulo ? ` · «${rev.titulo}»` : ''}</span>
            </div>
          </div>`}
          ${rev.estado === 'sin_revisar' && html`<span class="ayuda" role="status">No pudimos comprobarlo ahora. Ábrelo tú para asegurarte de que funciona.</span>`}
          ${rev.estado === 'drive_privado' && html`<div role="alert" class="aviso-urgente" style="flex-direction:column;align-items:stretch;gap:10px;padding:14px">
            <div style="display:flex;align-items:flex-start;gap:12px">
              ${I.candado()}
              <div style="display:flex;flex-direction:column;gap:3px">
                <span class="t">Este Drive es privado</span>
                <span class="d">Tus alumnos no podrán abrirlo. En Drive toca <strong>Compartir</strong> y elige <strong>«Cualquier persona con el enlace»</strong>.</span>
              </div>
            </div>
            <div class="dos">
              <a class="btn-chico urgente-borde" href=${url} target="_blank" rel="noopener">Abrir en Drive</a>
              <button class="btn-chico urgente" onClick=${() => comprobar(url)}>Ya lo cambié</button>
            </div>
          </div>`}
          ${rev.estado === 'no_abre' && html`<div role="alert" class="aviso-urgente" style="flex-direction:column;align-items:stretch;gap:10px;padding:14px">
            <div style="display:flex;align-items:flex-start;gap:12px">
              ${I.roto()}
              <div style="display:flex;flex-direction:column;gap:3px">
                <span class="t">Este enlace no abre</span>
                <span class="d">Revisa que esté bien copiado. Algunas páginas no dejan comprobarlas: si a ti te abre, puedes publicarlo igual.</span>
              </div>
            </div>
            <div class="dos">
              <a class="btn-chico urgente-borde" href=${url} target="_blank" rel="noopener">Probar abrirlo</a>
              <button class="btn-chico urgente" aria-pressed=${publicarIgual ? 'true' : 'false'} onClick=${() => setPublicarIgual(true)}>${publicarIgual ? 'Se publicará igual' : 'Me abre bien'}</button>
            </div>
          </div>`}
          <button class="enlace-texto" style="align-self:flex-start;padding:0 4px" onClick=${() => { setConEnlace(false); setLink(''); setRev({ estado: 'vacio' }); }}>Quitar enlace</button>
        </div>`}
      </section>

      <section class="paso">
        <div class="paso-cab"><span class="num" aria-hidden="true">2</span><h2>¿Qué es?</h2></div>
        <div class="opciones" role="radiogroup" aria-label="Tipo de actividad">
          <button class="opcion" role="radio" aria-checked=${tipo === 'tarea' ? 'true' : 'false'} onClick=${() => setTipo('tarea')}>
            <span class="t">Tarea</span><span class="d">Los alumnos entregan</span>
          </button>
          <button class="opcion" role="radio" aria-checked=${tipo === 'material' ? 'true' : 'false'} onClick=${() => setTipo('material')}>
            <span class="t">Material</span><span class="d">Solo para ver o leer</span>
          </button>
        </div>
        ${tipo === 'tarea' && html`<div style="display:flex;flex-direction:column;gap:10px;padding-top:4px">
          <span style="font-size:15px;font-weight:600">¿Para cuándo?</span>
          <div class="chips">
            ${fechas.map(([fid, label, f]) => html`<button key=${fid} class="chip" aria-pressed=${rapida === fid ? 'true' : 'false'} onClick=${() => { setRapida(fid); setVence(f); }}>${label}</button>`)}
            <button class="chip" aria-pressed=${rapida === 'otra' ? 'true' : 'false'} onClick=${() => { setRapida('otra'); setTimeout(() => document.getElementById('fecha')?.showPicker?.(), 50); }}>Otra fecha</button>
          </div>
          ${rapida === 'otra' && html`<div class="campo"><label for="fecha" class="solo-lector">Fecha de entrega</label>
            <input id="fecha" class="entrada" type="date" min=${editando ? undefined : hoyISO()} value=${vence} onInput=${(e) => setVence(e.target.value)} /></div>`}
          ${vence && html`<span class="ayuda">${textoVence(vence)}</span>`}
        </div>`}
      </section>

      ${editando && html`<button class="enlace-texto peligro" style="align-self:center" onClick=${quitar}>${confirmarQuitar ? '¿Seguro? Se borran también las entregas. Toca otra vez' : 'Eliminar actividad'}</button>`}
    </main>
    <footer class="pie">
      ${!enLineaAhora
        ? html`<button class="btn" disabled>Necesitas internet para publicar</button>`
        : listo
          ? html`<button class="btn" disabled=${ocupado} onClick=${publicar}>${ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : tipo === 'tarea' ? 'Publicar tarea' : 'Publicar material'}</button>`
          : html`<button class="btn" disabled>${textoBloqueo}</button>`}
    </footer>
  </div>`;
}

// ---------------- Quién entregó ----------------
export function QuienEntrego({ itemId }) {
  const enLineaAhora = useEnLinea();
  const [pestana, setPestana] = useState('faltan');
  const [visor, setVisor] = useState(null);
  const [verActividad, setVerActividad] = useState(false);
  const [cambiando, setCambiando] = useState(null);
  const [st, recargar] = useCarga(() => conCache('tarea:' + itemId, async () => {
    const item = await q(sb.from('items').select('*, clases(id,nombre,color,codigo)').eq('id', itemId).single());
    const [miembros, entregas, coment] = await Promise.all([
      q(sb.from('miembros').select('alumno_id,nombre').eq('clase_id', item.clase_id).eq('estado', 'aceptado').order('nombre')),
      q(sb.from('entregas').select('*').eq('item_id', itemId).order('entregada_en')),
      sb.from('comentarios').select('id', { count: 'exact', head: true }).eq('item_id', itemId),
    ]);
    return { item, miembros, entregas, comentarios: coment.count || 0 };
  }), [itemId]);

  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} reintentar=${() => recargar()} />`;
  const { item, miembros, entregas, comentarios } = st.datos;
  const porAlumno = Object.fromEntries(entregas.map((e) => [e.alumno_id, e]));
  const entregaron = miembros.filter((m) => porAlumno[m.alumno_id]);
  const faltan = miembros.filter((m) => !porAlumno[m.alumno_id]);
  const sinRevisar = entregaron.filter((m) => !porAlumno[m.alumno_id].revisada_en);
  const total = miembros.length;
  const pct = total ? Math.round((entregaron.length / total) * 100) : 0;
  const offline = !!st.guardadoEn || !enLineaAhora;

  const ver = async (m) => {
    const e = porAlumno[m.alumno_id];
    if (e.tipo === 'enlace') { window.open(e.url, '_blank', 'noopener'); return; }
    const { data, error } = await sb.storage.from('entregas').createSignedUrl(e.foto_path, 600);
    if (error) { toast('No se pudo abrir la foto'); return; }
    setVisor({ nombre: m.nombre, url: data.signedUrl, alumno: m.alumno_id });
  };
  const revisar = async (alumnos, valor) => {
    setCambiando(alumnos.length === 1 ? alumnos[0] : 'todas');
    const { error } = await sb.rpc('marcar_revisada', { p_item: itemId, p_alumnos: alumnos, p_revisada: valor });
    setCambiando(null);
    if (error) { toast('No se pudo guardar. Revisa tu conexión.'); return; }
    if (alumnos.length > 1) toast(`${alumnos.length} entregas marcadas como revisadas`);
    recargar(true);
  };
  const recordar = whatsapp(
    `Recordatorio de ${item.clases.nombre}: falta entregar «${item.titulo}» (${textoVence(item.vence).toLowerCase()}).\n` +
    (faltan.length <= 15 ? `Faltan: ${faltan.map((m) => primerNombre(m.nombre)).join(', ')}.\n` : '') +
    `Entrégala aquí: ${enlaceActividad(item, item.clases)}`);

  return html`<div class="pantalla" style=${estiloClase(item.clases.color)}>
    <header style="background:#fff;border-bottom:1px solid #E2E8E6;padding:12px 16px 14px 8px;display:flex;flex-direction:column;gap:12px;position:sticky;top:0;z-index:5">
      <div style="display:flex;align-items:center;gap:4px">
        <button class="volver" aria-label="Volver a la clase" onClick=${() => ir('/profe/c/' + item.clase_id)}>${I.atras({ size: 24 })}</button>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">
          <span style=${`font-size:13px;font-weight:500;color:${urgente(item.vence) ? '#C2410C' : '#4B5A58'}`}>Tarea · ${textoVence(item.vence).toLowerCase()}</span>
          <h1 style="margin:0;font-family:var(--titulo);font-size:22px;font-weight:800;overflow-wrap:anywhere">${item.titulo}</h1>
        </div>
        <a class="volver" aria-label="Editar tarea" href=${`#/profe/c/${item.clase_id}/actividad/${item.id}`}>${I.lapiz()}</a>
      </div>
      <div style="padding-left:8px;display:flex;flex-direction:column;gap:8px">
        <div class="acciones-tarea">
          <button class="btn-chico borde" aria-expanded=${verActividad ? 'true' : 'false'} onClick=${() => setVerActividad(!verActividad)}>${verActividad ? 'Ocultar actividad' : 'Ver actividad'}</button>
          <a class="btn-chico borde" href=${`#/c/${item.id}`}>${I.chat({ size: 16 })} ${comentarios} ${comentarios === 1 ? 'comentario' : 'comentarios'}</a>
          <a class="btn-chico borde" href=${whatsapp(mensajeAviso(item, item.clases))} target="_blank" rel="noopener">${I.whatsapp({ size: 18 })} Avisar al grupo</a>
        </div>
        ${verActividad && html`<${DetalleActividad} item=${item} />`}
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;gap:8px;margin-top:4px">
          <span><strong style="font-size:16px">${entregaron.length} de ${total}</strong> entregaron</span>
          ${sinRevisar.length > 0 && html`<span class="por-revisar">${sinRevisar.length} por revisar</span>`}
        </div>
        <div class="progreso" role="progressbar" aria-label="Entregas" aria-valuenow=${entregaron.length} aria-valuemin="0" aria-valuemax=${total}><div style=${`width:${pct}%`}></div></div>
        <div class="pestanas" role="tablist">
          <button class="pestana" role="tab" aria-selected=${pestana === 'faltan' ? 'true' : 'false'} onClick=${() => setPestana('faltan')}>Faltan (${faltan.length})</button>
          <button class="pestana" role="tab" aria-selected=${pestana === 'entregaron' ? 'true' : 'false'} onClick=${() => setPestana('entregaron')}>Entregaron (${entregaron.length})</button>
        </div>
      </div>
    </header>
    ${offline && html`<${SinRed} guardadoEn=${st.guardadoEn} texto="Las fotos se ven cuando vuelva la conexión." />`}
    <main class="cuerpo" style="gap:8px">
      ${total === 0 && html`<div class="vacio"><strong>Aún no hay alumnos</strong><span>Cuando aceptes alumnos, aquí verás quién entregó.</span></div>`}
      ${pestana === 'faltan' && total > 0 && faltan.length === 0 && html`<div class="vacio"><strong>¡Todos entregaron!</strong></div>`}
      ${pestana === 'faltan' && faltan.map((m) => html`<div class="fila" key=${m.alumno_id}>
        <span class="avatar" aria-hidden="true">${iniciales(m.nombre)}</span>
        <span class="n"><b>${m.nombre}</b></span>
        <span class="falta">Sin entregar</span>
      </div>`)}
      ${pestana === 'entregaron' && entregaron.length === 0 && total > 0 && html`<div class="vacio"><span>Nadie ha entregado todavía.</span></div>`}
      ${pestana === 'entregaron' && sinRevisar.length > 1 && !offline && html`<button class="btn-chico borde" style="align-self:flex-end" disabled=${cambiando === 'todas'}
        onClick=${() => revisar(sinRevisar.map((m) => m.alumno_id), true)}>${I.ok({ size: 16, stroke: '#0F766E' })} Marcar todas como revisadas</button>`}
      ${pestana === 'entregaron' && entregaron.map((m) => {
        const e = porAlumno[m.alumno_id];
        const tarde = item.vence && diasHasta(e.entregada_en.slice(0, 10)) > diasHasta(item.vence);
        return html`<div class="fila" key=${m.alumno_id}>
          <span class="avatar" aria-hidden="true">${iniciales(m.nombre)}</span>
          <span class="n"><b>${m.nombre}</b>
            <span>${e.tipo === 'foto' ? I.camara({ size: 14 }) : I.enlace({ size: 14 })} ${e.tipo === 'foto' ? 'Foto' : 'Enlace'} · ${cuando(e.entregada_en)}${tarde ? ' · tarde' : ''}</span></span>
          <button class="btn-chico borde" aria-label=${`Ver entrega de ${m.nombre}`} disabled=${offline} onClick=${() => ver(m)}>Ver</button>
          <button class=${'revisado' + (e.revisada_en ? ' si' : '')} aria-pressed=${e.revisada_en ? 'true' : 'false'} disabled=${offline || cambiando === m.alumno_id}
            aria-label=${`${e.revisada_en ? 'Revisado' : 'Marcar como revisado'}: ${m.nombre}`} onClick=${() => revisar([m.alumno_id], !e.revisada_en)}>
            ${I.ok({ size: 16, stroke: e.revisada_en ? '#fff' : '#4B5A58' })}<span>${e.revisada_en ? 'Revisado' : 'Revisar'}</span>
          </button>
        </div>`;
      })}
    </main>
    ${faltan.length > 0 && html`<footer class="pie">
      <a class="btn whatsapp" href=${recordar} target="_blank" rel="noopener">${I.whatsapp()} Recordar a los que faltan</a>
      <span class="ayuda" style="text-align:center">Se abre WhatsApp con un mensaje listo para tu grupo.</span>
    </footer>`}
    ${visor && html`<div class="visor" role="dialog" aria-modal="true" aria-label=${`Foto de ${visor.nombre}`}>
      <div class="barra"><span style="font-weight:600">${visor.nombre}</span>
        <span style="display:flex;gap:8px">
          ${!porAlumno[visor.alumno]?.revisada_en && html`<button class="btn-chico" onClick=${() => { revisar([visor.alumno], true); setVisor(null); }}>Marcar revisado</button>`}
          <button class="btn-chico borde" onClick=${() => setVisor(null)}>Cerrar</button>
        </span></div>
      <img src=${visor.url} alt=${`Entrega de ${visor.nombre}`} />
    </div>`}
  </div>`;
}

