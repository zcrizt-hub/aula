import { useEffect, useRef, useState } from 'preact/hooks';
import {
  sb, q, ir, conCache, color, COLORES, iniciales, primerNombre, textoVence, urgente, diaCorto, cuando,
  copiar, whatsapp, enlaceApp, fuenteDe, esDrive, urlValida, normalizarUrl, revisarEnlace,
  sumarDias, proximoViernes, hoyISO, diasHasta, enLinea,
} from './lib.js';
import { html, I, Cabecera, SinRed, Cargando, Fallo, estiloClase, toast, useEnLinea, useCarga } from './ui.js';

const textoProblema = { drive_privado: 'Drive privado · tus alumnos no lo pueden abrir', no_abre: 'No abre · revisa el enlace' };
const mensajeCodigo = (c) =>
  `Entra a mi clase «${c.nombre}». Abre este enlace y escribe tu nombre: ${enlaceApp()}#/entrar?codigo=${c.codigo}\n(Código: ${c.codigo})`;

// Borra tareas o materiales y también las fotos de sus entregas, para liberar espacio.
export async function eliminarItems(ids) {
  const fotos = await q(sb.from('entregas').select('foto_path').in('item_id', ids).not('foto_path', 'is', null));
  const rutas = fotos.map((f) => f.foto_path);
  for (let i = 0; i < rutas.length; i += 100) {
    const { error } = await sb.storage.from('entregas').remove(rutas.slice(i, i + 100));
    if (error) throw error;
  }
  await q(sb.from('items').delete().in('id', ids));
  return rutas.length;
}

function ConfirmarEliminar({ items, porItem, cancelar, confirmar, ocupado }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && !ocupado && cancelar();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [ocupado]);
  const entregas = items.reduce((n, i) => n + (porItem[i.id] || 0), 0);
  const uno = items.length === 1;
  return html`<div>
    <button class="hoja-fondo" aria-label="Cancelar" onClick=${() => !ocupado && cancelar()}></button>
    <section class="hoja dialogo" role="alertdialog" aria-modal="true" aria-labelledby="conf-t" aria-describedby="conf-d">
      <h2 id="conf-t">${uno ? `¿Eliminar «${items[0].titulo}»?` : `¿Eliminar ${items.length} actividades?`}</h2>
      ${!uno && html`<ul class="conf-lista">${items.slice(0, 5).map((i) => html`<li key=${i.id}>${i.titulo}</li>`)}${items.length > 5 && html`<li>y ${items.length - 5} más</li>`}</ul>`}
      <p id="conf-d" class="ayuda" style="margin:0 4px;font-size:15px">
        ${entregas === 1 ? 'También se borra la entrega que ya hizo un alumno, con su foto y los comentarios. ' : entregas > 1 ? `También se borran las ${entregas} entregas de tus alumnos, con sus fotos y los comentarios. ` : 'También se borran sus comentarios. '}
        Tus alumnos ya no ${uno ? 'la' : 'las'} verán. Esto no se puede deshacer.
      </p>
      <button class="btn urgente" style="margin-top:8px" disabled=${ocupado} onClick=${confirmar}>${ocupado ? 'Eliminando…' : 'Sí, eliminar'}</button>
      <button class="btn secundario" disabled=${ocupado} onClick=${cancelar}>Cancelar</button>
    </section>
  </div>`;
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
  useEffect(() => { if (st.datos && st.datos.length === 0) location.replace('#/profe/nueva?primera=1'); }, [st.datos]);
  if (st.cargando) return html`<${Cargando} />`;
  if (st.error) return html`<${Fallo} error=${st.error} reintentar=${() => recargar()} />`;
  const clases = st.datos;
  const offline = !!st.guardadoEn || !enLineaAhora;
  const salir = async () => { await sb.auth.signOut(); localStorage.clear(); ir('/'); };
  return html`<div class="pantalla">
    <header class="cab-inicio">
      <img src="./icono.svg" alt="" width="36" height="36" class="logo-chico" />
      <h1>Mis clases</h1>
      ${offline
        ? html`<button class="boton-mas" disabled aria-label="Crear clase: necesitas internet">${I.mas({ size: 26 })}</button>`
        : html`<a class="boton-mas" href="#/profe/nueva" aria-label="Crear una clase nueva" title="Crear una clase nueva">${I.mas({ size: 26 })}</a>`}
    </header>
    ${offline && html`<${SinRed} guardadoEn=${st.guardadoEn} texto="Para crear clases, espera a tener conexión." />`}
    <main class="cuerpo cuadros">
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
      <button class="enlace-texto" style="grid-column:1/-1;justify-self:center;color:#4B5A58" onClick=${salir}>Cerrar sesión</button>
    </main>
  </div>`;
}

// ---------------- Mi clase ----------------
async function cargarClase(id) {
  const [clases, items, miembros, entregas] = await Promise.all([
    q(sb.from('clases').select('id,nombre,codigo,color,miembros(estado),items(tipo,creado_en)').order('creada_en')),
    q(sb.from('items').select('*').eq('clase_id', id).order('creado_en', { ascending: false })),
    q(sb.from('miembros').select('alumno_id,nombre,estado,creado_en').eq('clase_id', id).order('creado_en')),
    q(sb.from('entregas').select('item_id').eq('clase_id', id)),
  ]);
  return { clases, items, miembros, entregas };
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
  const revisados = useRef(false);

  useEffect(() => { localStorage.setItem('ultimaClase', id); revisados.current = false; }, [id]);

  // Revisa en segundo plano los enlaces que hace días no se comprueban
  useEffect(() => {
    if (!st.datos || st.guardadoEn || revisados.current || !enLinea()) return;
    revisados.current = true;
    const viejos = st.datos.items.filter((i) => !i.revisado_en || Date.now() - new Date(i.revisado_en) > 3 * 86400000).slice(0, 5);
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
  const { clases, items, miembros, entregas } = st.datos;
  const clase = clases.find((c) => c.id === id);
  if (!clase) { ir('/profe'); return null; }
  const offline = !!st.guardadoEn || !enLineaAhora;
  const k = color(clase.color);

  const aceptados = miembros.filter((m) => m.estado === 'aceptado');
  const pendientes = miembros.filter((m) => m.estado === 'pendiente' && !ocultos.includes(m.alumno_id));
  const rotos = items.filter((i) => i.problema);
  const porItem = {};
  entregas.forEach((e) => { porItem[e.item_id] = (porItem[e.item_id] || 0) + 1; });
  const semana = items.filter((i) => Date.now() - new Date(i.creado_en) < 7 * 86400000 || (i.vence && diasHasta(i.vence) >= 0));
  const antes = items.filter((i) => !semana.includes(i));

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

  const tarjeta = (i) => {
    const esTarea = i.tipo === 'tarea';
    const todos = esTarea && aceptados.length > 0 && (porItem[i.id] || 0) >= aceptados.length;
    const meta = i.problema
      ? html`<span class="meta urgente">${textoProblema[i.problema]}</span>`
      : html`<span class="meta">${esTarea ? (todos ? `${textoVence(i.vence)} · todos entregaron` : `${textoVence(i.vence)} · ${porItem[i.id] || 0} de ${aceptados.length} entregaron`) : `${i.fuente || fuenteDe(i.url)} · ${diaCorto(i.creado_en)}`}</span>`;
    if (seleccionando) {
      const sel = elegidos.includes(i.id);
      return html`<button key=${i.id} class=${'tarjeta' + (sel ? ' elegida' : '')} role="checkbox" aria-checked=${sel ? 'true' : 'false'} onClick=${() => alternar(i.id)}>
        <span class="casilla" aria-hidden="true">${sel && I.ok({ size: 16, stroke: '#fff' })}</span>
        <div class="info">
          <span class=${'etiqueta ' + i.tipo}>${esTarea ? 'Tarea' : 'Material'}</span>
          <span class="titulo">${i.titulo}</span>
          ${meta}
        </div>
      </button>`;
    }
    return html`<a key=${i.id} class=${'tarjeta' + (i.problema ? ' roto' : '')} href=${esTarea ? `#/profe/t/${i.id}` : `#/profe/c/${id}/enlace/${i.id}`}>
      <div class="info">
        <span class=${'etiqueta ' + i.tipo}>${esTarea ? 'Tarea' : 'Material'}</span>
        <span class="titulo">${i.titulo}</span>
        ${meta}
      </div>
      ${I.sig()}
    </a>`;
  };

  return html`<div class="pantalla" style=${estiloClase(clase.color)}>
    <header class="cab-clase">
      <a class="volver-clases" href="#/profe">${I.atras({ size: 18 })} Mis clases</a>
      <h1><button class="selector" aria-haspopup="dialog" aria-label=${`Cambiar de clase. Clase actual: ${clase.nombre}`} onClick=${() => setHoja(true)}>
        <span class="pre">Mi clase${clases.length > 1 ? ` · ${clases.length} clases` : ''}</span>
        <span style="display:flex;align-items:center;gap:6px">
          <span class="nombre">${clase.nombre}</span>
          <span class="flecha">${I.abajo({ stroke: k.hex })}</span>
        </span>
      </button></h1>
      <button class="codigo-btn" aria-label=${`Copiar código de clase ${clase.codigo}`} onClick=${copiarCodigo}>
        <span style="display:flex;flex-direction:column;gap:1px">
          <span class="l">Código de clase</span>
          <span class="c">${clase.codigo}</span>
        </span>
        <span class="b">${I.copiar()} ${copiado ? '¡Copiado!' : 'Copiar'}</span>
      </button>
    </header>

    ${offline && html`<${SinRed} guardadoEn=${st.guardadoEn} texto="Para agregar enlaces o aceptar alumnos, espera a tener conexión." />`}

    <main class="cuerpo lista">
      ${!offline && rotos.length > 0 && html`<div role="alert" class="aviso-urgente">
        ${I.roto({ size: 24 })}
        <div style="flex:1;display:flex;flex-direction:column;gap:2px;min-width:0">
          <span class="t">${rotos.length === 1 ? 'Un enlace no abre' : `${rotos.length} enlaces no abren`}</span>
          <span class="d">«${rotos[0].titulo}»: ${rotos[0].problema === 'drive_privado' ? 'el Drive es privado' : 'no se pudo abrir'}</span>
        </div>
        <a class="btn-chico urgente" href=${`#/profe/c/${id}/enlace/${rotos[0].id}`}>Arreglar</a>
      </div>`}

      ${!offline && pendientes.length > 0 && html`<section aria-label="Solicitudes para entrar" class="solicitudes">
        <span style="font-size:15px;font-weight:700">${pendientes.length === 1 ? '1 alumno quiere entrar' : `${pendientes.length} alumnos quieren entrar`}</span>
        ${pendientes.map((m) => html`<div class="persona" key=${m.alumno_id}>
          <span class="avatar" aria-hidden="true">${iniciales(m.nombre)}</span>
          <span class="n">${m.nombre}</span>
          <button class="btn-chico borde" style="padding:0 12px;font-size:14px" onClick=${() => decidir(m, 'rechazado')}>Rechazar</button>
          <button class="btn-chico" style="padding:0 14px;font-size:14px" onClick=${() => decidir(m, 'aceptado')}>Aceptar</button>
        </div>`)}
      </section>`}

      ${items.length === 0 && html`<div class="vacio">
        <strong>Tu clase está lista</strong>
        <span>Pasa el código a tus alumnos y agrega tu primer enlace.</span>
        <a class="btn whatsapp" style="max-width:320px" href=${whatsapp(mensajeCodigo(clase))} target="_blank" rel="noopener">${I.whatsapp()} Enviar código por WhatsApp</a>
        ${aceptados.length > 0 && html`<span>${aceptados.length} ${aceptados.length === 1 ? 'alumno' : 'alumnos'} en la clase</span>`}
      </div>`}

      ${items.length > 0 && !offline && html`<div class="barra-lista">
        <span class="ayuda">${seleccionando ? (elegidos.length ? `${elegidos.length} ${elegidos.length === 1 ? 'elegida' : 'elegidas'}` : 'Toca las que quieres eliminar') : `${items.length} ${items.length === 1 ? 'actividad' : 'actividades'}`}</span>
        ${seleccionando
          ? html`<span style="display:flex;gap:6px">
              <button class="btn-chico borde" onClick=${() => setElegidos(elegidos.length === items.length ? [] : items.map((i) => i.id))}>${elegidos.length === items.length ? 'Ninguna' : 'Todas'}</button>
              <button class="btn-chico borde" onClick=${salirSeleccion}>Listo</button>
            </span>`
          : html`<button class="btn-chico borde" onClick=${() => setSeleccionando(true)}>Seleccionar</button>`}
      </div>`}
      ${semana.length > 0 && html`<h2 class="seccion-titulo">Esta semana</h2>`}
      ${semana.map(tarjeta)}
      ${antes.length > 0 && html`<h2 class="seccion-titulo">Antes</h2>`}
      ${antes.map(tarjeta)}
    </main>

    <footer class="pie">
      ${seleccionando
        ? html`<button class="btn urgente" disabled=${!elegidos.length} onClick=${() => setConfirmar(true)}>${elegidos.length ? `Eliminar (${elegidos.length})` : 'Elige qué eliminar'}</button>`
        : offline
        ? html`<button class="btn" disabled>Agregar enlace: necesitas internet</button>`
        : html`<a class="btn" href=${`#/profe/c/${id}/enlace`}>${I.mas()} Agregar enlace</a>`}
    </footer>

    ${confirmar && html`<${ConfirmarEliminar} items=${items.filter((i) => elegidos.includes(i.id))} porItem=${porItem} ocupado=${borrando} cancelar=${() => setConfirmar(false)} confirmar=${borrar} />`}
    ${hoja && html`<${HojaClases} clases=${clases} actual=${clase} cerrar=${() => setHoja(false)} cambiarColor=${cambiarColor} alumnos=${aceptados.length} />`}
  </div>`;
}

function HojaClases({ clases, actual, cerrar, cambiarColor, alumnos }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && cerrar();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);
  const salir = async () => { await sb.auth.signOut(); localStorage.clear(); ir('/'); };
  return html`<div>
    <button class="hoja-fondo" aria-label="Cerrar" onClick=${cerrar}></button>
    <section class="hoja" role="dialog" aria-modal="true" aria-label="Tus clases">
      <span class="asa" aria-hidden="true"></span>
      <h2>Tus clases</h2>
      ${clases.map((c) => {
        const k = color(c.color);
        const sel = c.id === actual.id;
        const n = (c.miembros || []).filter((m) => m.estado === 'aceptado').length;
        const t = (c.items || []).filter((i) => i.tipo === 'tarea' && Date.now() - new Date(i.creado_en) < 7 * 86400000).length;
        return html`<button key=${c.id} class="clase-opcion" aria-current=${sel ? 'true' : 'false'}
          style=${`border-color:${sel ? k.hex : '#E2E8E6'};background:${sel ? k.tint : '#fff'}`}
          onClick=${() => { cerrar(); ir('/profe/c/' + c.id); }}>
          <span class="cuadro" aria-hidden="true" style=${`background:${k.hex}`}>${c.nombre[0]}</span>
          <span style="flex:1;display:flex;flex-direction:column;gap:2px;min-width:0">
            <span style="font-size:16px;font-weight:700">${c.nombre}</span>
            <span style="font-size:13px;color:#4B5A58">${n} ${n === 1 ? 'alumno' : 'alumnos'} · ${t ? `${t} ${t === 1 ? 'tarea' : 'tareas'} esta semana` : 'nada esta semana'}</span>
          </span>
          ${sel && I.ok({ stroke: k.hex })}
        </button>`;
      })}
      <div class="caja-gris" style="margin-top:4px">
        <span style="font-size:14px;font-weight:600">Color de ${actual.nombre}</span>
        <div class="muestras" role="radiogroup" aria-label="Color de la clase">
          ${Object.entries(COLORES).map(([id, k]) => html`<button key=${id} role="radio" class="muestra" aria-checked=${actual.color === id ? 'true' : 'false'} aria-label=${k.label}
            style=${`background:${k.hex};border-color:${actual.color === id ? k.hex : 'transparent'}`} onClick=${() => cambiarColor(id)}></button>`)}
        </div>
      </div>
      <a class="btn whatsapp" style="margin-top:6px;min-height:52px;font-size:16px" href=${whatsapp(mensajeCodigo(actual))} target="_blank" rel="noopener">${I.whatsapp()} Enviar código por WhatsApp</a>
      <a class="btn punteado" style="margin-top:2px" href="#/profe/nueva" onClick=${cerrar}>${I.mas({ size: 20 })} Crear otra clase</a>
      <button class="enlace-texto" style="align-self:center;color:#4B5A58" onClick=${salir}>Cerrar sesión</button>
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

// ---------------- Agregar o arreglar enlace ----------------
export function AgregarEnlace({ claseId, itemId }) {
  const editando = !!itemId;
  const enLineaAhora = useEnLinea();
  const [cargado, setCargado] = useState(!editando);
  const [link, setLink] = useState('');
  const [titulo, setTitulo] = useState('');
  const [tituloTocado, setTituloTocado] = useState(false);
  const [rev, setRev] = useState({ estado: 'vacio' }); // vacio | revisando | ok | drive_privado | no_abre | sin_revisar
  const [tipo, setTipo] = useState('tarea');
  const [vence, setVence] = useState(proximoViernes());
  const [rapida, setRapida] = useState('vie');
  const [ocupado, setOcupado] = useState(false);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const [publicarIgual, setPublicarIgual] = useState(false);
  const turno = useRef(0);

  useEffect(() => {
    if (!editando) return;
    (async () => {
      const it = await q(sb.from('items').select('*').eq('id', itemId).single());
      setLink(it.url); setTitulo(it.titulo); setTituloTocado(true); setTipo(it.tipo);
      if (it.vence) { setVence(it.vence); setRapida('otra'); }
      setCargado(true);
      comprobar(it.url);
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
      if (r.titulo && !tituloTocado) setTitulo(r.titulo);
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

  const url = normalizarUrl(link);
  const valida = urlValida(url);
  const ok = valida && (rev.estado === 'ok' || rev.estado === 'sin_revisar' || (rev.estado === 'no_abre' && publicarIgual));
  const listo = ok && titulo.trim() && (tipo === 'material' || vence);

  const publicar = async () => {
    setOcupado(true);
    const fila = {
      clase_id: claseId, tipo, titulo: titulo.trim(), url, fuente: rev.fuente || fuenteDe(url),
      vence: tipo === 'tarea' ? vence : null,
      problema: rev.estado === 'no_abre' ? 'no_abre' : null,
      revisado_en: rev.estado === 'sin_revisar' ? null : new Date().toISOString(),
    };
    const { error } = editando
      ? await sb.from('items').update(fila).eq('id', itemId)
      : await sb.from('items').insert(fila);
    setOcupado(false);
    if (error) { toast('No se pudo guardar. Revisa tu conexión.'); return; }
    toast(editando ? 'Cambios guardados' : tipo === 'tarea' ? 'Tarea publicada' : 'Material publicado');
    ir('/profe/c/' + claseId);
  };
  const quitar = async () => {
    if (!confirmarQuitar) { setConfirmarQuitar(true); return; }
    try { await eliminarItems([itemId]); } catch { toast('No se pudo quitar'); return; }
    toast('Quitado de la clase');
    ir('/profe/c/' + claseId);
  };

  const fechas = [
    ['man', 'Mañana', sumarDias(1)], ['vie', 'Viernes', proximoViernes()], ['sem', 'En 1 semana', sumarDias(7)],
  ];
  const tituloCampo = html`<div class="campo">
    <label for="titulo">Nombre (así lo verán tus alumnos)</label>
    <input id="titulo" class="entrada" style="font-size:16px" maxlength="120" placeholder="Ej.: Ejercicios pág. 34" value=${titulo}
      onInput=${(e) => { setTitulo(e.target.value); setTituloTocado(true); }} />
  </div>`;

  if (!cargado) return html`<${Cargando} />`;
  return html`<div class="pantalla">
    <${Cabecera} titulo=${editando ? 'Arreglar enlace' : 'Agregar enlace'} volverA=${'/profe/c/' + claseId} />
    <main class="cuerpo" style="gap:28px;padding-top:20px">
      <section class="paso">
        <div class="paso-cab"><span class="num" aria-hidden="true">1</span><h2>Pega el enlace</h2></div>
        <label for="link" class="ayuda">YouTube, Drive o cualquier página</label>
        <div style="display:flex;gap:8px">
          <input id="link" class="entrada" style="font-size:16px;border-color:#0F766E" type="url" inputmode="url" autocomplete="off" placeholder="https://"
            value=${link} onInput=${(e) => alCambiar(e.target.value)} />
          ${navigator.clipboard?.readText && html`<button class="btn-chico borde" style="height:56px" onClick=${pegar}>Pegar</button>`}
        </div>
        ${rev.estado === 'vacio' && html`<span class="ayuda">${link.trim() ? 'Ese enlace no parece completo.' : 'Al pegarlo, comprobamos que el enlace abre.'}</span>`}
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
        ${ok && tituloCampo}
      </section>

      <section class=${'paso' + (ok ? '' : ' apagado')}>
        <div class="paso-cab"><span class="num" aria-hidden="true">2</span><h2>¿Qué es?</h2></div>
        <div class="opciones" role="radiogroup" aria-label="Tipo de contenido">
          <button class="opcion" role="radio" aria-checked=${tipo === 'material' ? 'true' : 'false'} disabled=${!ok} onClick=${() => setTipo('material')}>
            <span class="t">Material</span><span class="d">Para ver o leer</span>
          </button>
          <button class="opcion" role="radio" aria-checked=${tipo === 'tarea' ? 'true' : 'false'} disabled=${!ok} onClick=${() => setTipo('tarea')}>
            <span class="t">Tarea</span><span class="d">Los alumnos entregan</span>
          </button>
        </div>
        ${tipo === 'tarea' && html`<div style="display:flex;flex-direction:column;gap:10px;padding-top:4px">
          <span style="font-size:15px;font-weight:600">¿Para cuándo?</span>
          <div class="chips">
            ${fechas.map(([id, label, f]) => html`<button key=${id} class="chip" disabled=${!ok} aria-pressed=${rapida === id ? 'true' : 'false'} onClick=${() => { setRapida(id); setVence(f); }}>${label}</button>`)}
            <button class="chip" disabled=${!ok} aria-pressed=${rapida === 'otra' ? 'true' : 'false'} onClick=${() => { setRapida('otra'); setTimeout(() => document.getElementById('fecha')?.showPicker?.(), 50); }}>Otra fecha</button>
          </div>
          ${rapida === 'otra' && html`<div class="campo"><label for="fecha" class="solo-lector">Fecha de entrega</label>
            <input id="fecha" class="entrada" type="date" min=${hoyISO()} value=${vence} onInput=${(e) => setVence(e.target.value)} /></div>`}
          ${vence && html`<span class="ayuda">${textoVence(vence)}</span>`}
        </div>`}
      </section>

      ${editando && html`<button class="enlace-texto peligro" style="align-self:center" onClick=${quitar}>${confirmarQuitar ? '¿Seguro? Se borran también las entregas. Toca otra vez' : 'Eliminar de la clase'}</button>`}
    </main>
    <footer class="pie">
      ${!enLineaAhora
        ? html`<button class="btn" disabled>Necesitas internet para publicar</button>`
        : listo
          ? html`<button class="btn" disabled=${ocupado} onClick=${publicar}>${ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : tipo === 'tarea' ? 'Publicar tarea' : 'Publicar material'}</button>`
          : html`<button class="btn" disabled>${rev.estado === 'drive_privado' ? 'Primero haz público el Drive' : rev.estado === 'revisando' ? 'Comprobando…' : !valida ? 'Pega un enlace' : ok && !titulo.trim() ? 'Ponle un nombre' : 'Revisa el enlace'}</button>`}
    </footer>
  </div>`;
}

// ---------------- Quién entregó ----------------
export function QuienEntrego({ itemId }) {
  const enLineaAhora = useEnLinea();
  const [pestana, setPestana] = useState('faltan');
  const [visor, setVisor] = useState(null);
  const [st, recargar] = useCarga(() => conCache('tarea:' + itemId, async () => {
    const item = await q(sb.from('items').select('*, clases(id,nombre,color)').eq('id', itemId).single());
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
  const total = miembros.length;
  const pct = total ? Math.round((entregaron.length / total) * 100) : 0;
  const offline = !!st.guardadoEn || !enLineaAhora;

  const ver = async (m) => {
    const e = porAlumno[m.alumno_id];
    if (e.tipo === 'enlace') { window.open(e.url, '_blank', 'noopener'); return; }
    const { data, error } = await sb.storage.from('entregas').createSignedUrl(e.foto_path, 600);
    if (error) { toast('No se pudo abrir la foto'); return; }
    setVisor({ nombre: m.nombre, url: data.signedUrl });
  };
  const recordar = whatsapp(
    `Recordatorio de ${item.clases.nombre}: falta entregar «${item.titulo}» (${textoVence(item.vence).toLowerCase()}).\n` +
    (faltan.length <= 15 ? `Faltan: ${faltan.map((m) => primerNombre(m.nombre)).join(', ')}.\n` : '') +
    `Entrega aquí: ${enlaceApp()}`);

  return html`<div class="pantalla" style=${estiloClase(item.clases.color)}>
    <header style="background:#fff;border-bottom:1px solid #E2E8E6;padding:12px 16px 14px 8px;display:flex;flex-direction:column;gap:12px;position:sticky;top:0;z-index:5">
      <div style="display:flex;align-items:center;gap:4px">
        <button class="volver" aria-label="Volver" onClick=${() => ir('/profe/c/' + item.clase_id)}>${I.atras({ size: 24 })}</button>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">
          <span style=${`font-size:13px;font-weight:500;color:${urgente(item.vence) ? '#C2410C' : '#4B5A58'}`}>Tarea · ${textoVence(item.vence).toLowerCase()}</span>
          <h1 style="margin:0;font-family:var(--titulo);font-size:22px;font-weight:800;overflow-wrap:anywhere">${item.titulo}</h1>
        </div>
        <a class="volver" aria-label="Editar tarea" href=${`#/profe/c/${item.clase_id}/enlace/${item.id}`}>${I.lapiz()}</a>
      </div>
      <div style="padding-left:8px;display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;gap:8px">
          <span><strong style="font-size:16px">${entregaron.length} de ${total}</strong> entregaron</span>
          <span style="display:flex;gap:4px">
            <a class="btn-chico borde" style="height:36px;padding:0 10px;font-size:14px" href=${item.url} target="_blank" rel="noopener">${I.abrir({ size: 16 })} Abrir</a>
            <a class="btn-chico borde" style="height:36px;padding:0 10px;font-size:14px" href=${`#/c/${item.id}`}>${I.chat({ size: 16 })} ${comentarios}</a>
          </span>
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
      ${pestana === 'entregaron' && entregaron.map((m) => {
        const e = porAlumno[m.alumno_id];
        const tarde = item.vence && diasHasta(e.entregada_en.slice(0, 10)) > diasHasta(item.vence);
        return html`<div class="fila" key=${m.alumno_id}>
          <span class="avatar" aria-hidden="true">${iniciales(m.nombre)}</span>
          <span class="n"><b>${m.nombre}</b>
            <span>${e.tipo === 'foto' ? I.camara({ size: 14 }) : I.enlace({ size: 14 })} ${e.tipo === 'foto' ? 'Foto' : 'Enlace'} · ${cuando(e.entregada_en)}${tarde ? ' · tarde' : ''}</span></span>
          <button class="btn-chico borde" aria-label=${`Ver entrega de ${m.nombre}`} disabled=${offline} onClick=${() => ver(m)}>Ver</button>
        </div>`;
      })}
    </main>
    ${faltan.length > 0 && html`<footer class="pie">
      <a class="btn whatsapp" href=${recordar} target="_blank" rel="noopener">${I.whatsapp()} Recordar a los que faltan</a>
      <span class="ayuda" style="text-align:center">Se abre WhatsApp con un mensaje listo para tu grupo.</span>
    </footer>`}
    ${visor && html`<div class="visor" role="dialog" aria-modal="true" aria-label=${`Foto de ${visor.nombre}`}>
      <div class="barra"><span style="font-weight:600">${visor.nombre}</span>
        <button class="btn-chico borde" onClick=${() => setVisor(null)}>Cerrar</button></div>
      <img src=${visor.url} alt=${`Entrega de ${visor.nombre}`} />
    </div>`}
  </div>`;
}
