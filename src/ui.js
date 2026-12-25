import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import htm from 'htm';
import { atras, color, horaGuardado, sb, fuenteDe } from './lib.js';

export const html = htm.bind(h);

// Íconos de trazo (sin emojis)
const svg = (d, { size = 22, stroke = 'currentColor', width = 2 } = {}) => html`
  <svg aria-hidden="true" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke=${stroke}
    stroke-width=${width} stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const I = {
  atras: (o) => svg(html`<path d="M15 6l-6 6 6 6"/>`, o),
  sig: (o) => svg(html`<path d="M9 6l6 6-6 6"/>`, { size: 20, stroke: '#4B5A58', ...o }),
  abajo: (o) => svg(html`<path d="M6 9l6 6 6-6"/>`, { size: 18, width: 2.5, ...o }),
  mas: (o) => svg(html`<path d="M12 5v14M5 12h14"/>`, { width: 2.5, ...o }),
  copiar: (o) => svg(html`<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>`, { size: 18, ...o }),
  ok: (o) => svg(html`<path d="M5 12l5 5 9-10"/>`, { width: 3, ...o }),
  roto: (o) => svg(html`<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/><path d="M4 4l16 16"/>`, { size: 24, stroke: '#C2410C', ...o }),
  candado: (o) => svg(html`<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`, { size: 24, stroke: '#C2410C', ...o }),
  sinRed: (o) => svg(html`<path d="M2 8.5a15 15 0 0 1 20 0"/><path d="M5.5 12a10 10 0 0 1 13 0"/><path d="M9 15.5a5 5 0 0 1 6 0"/><path d="M12 19h.01"/><path d="M3 3l18 18"/>`, { size: 20, stroke: '#fff', ...o }),
  camara: (o) => svg(html`<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>`, { size: 28, ...o }),
  enlace: (o) => svg(html`<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>`, { size: 28, ...o }),
  abrir: (o) => svg(html`<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>`, { size: 18, ...o }),
  enviar: (o) => svg(html`<path d="M5 12h14M13 6l6 6-6 6"/>`, { width: 2.5, ...o }),
  libro: (o) => svg(html`<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>`, { size: 44, ...o }),
  whatsapp: (o) => svg(html`<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>`, { size: 22, ...o }),
  lapiz: (o) => svg(html`<path d="M4 20h4L19 9l-4-4L4 16z"/>`, { size: 20, ...o }),
  ajustes: (o) => svg(html`<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>`, { size: 18, ...o }),
  puntos: (o) => html`<svg width=${o?.size || 24} height=${o?.size || 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>`,
  cerrar: (o) => svg(html`<path d="M6 6l12 12M18 6L6 18"/>`, { width: 2.5, ...o }),
  buscar: (o) => svg(html`<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>`, { size: 20, ...o }),
  chat: (o) => svg(html`<path d="M4 5h16v11H9l-5 4z"/>`, { size: 18, ...o }),
};

export function Cabecera({ titulo, pre, volverA, extra }) {
  return html`<header class="cabecera">
    <button class="volver" aria-label="Volver" onClick=${() => atras(volverA)}>${I.atras({ size: 24 })}</button>
    <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px">
      ${pre && html`<span class="pre">${pre}</span>`}
      <h1>${titulo}</h1>
    </div>
    ${extra}
  </header>`;
}

export function SinRed({ guardadoEn, texto }) {
  return html`<div role="status" class="sin-red">
    <span style="flex-shrink:0;margin-top:1px">${I.sinRed()}</span>
    <span style="display:flex;flex-direction:column;gap:2px">
      <span class="t">Sin internet</span>
      <span class="d">${guardadoEn ? `Ves la lista guardada a las ${horaGuardado(guardadoEn)}. ` : ''}${texto}</span>
    </span>
  </div>`;
}

export const Cargando = () => html`<div class="cargando" role="status">Cargando…</div>`;

export function Fallo({ error, reintentar }) {
  return html`<div class="centro">
    <h1 style="font-size:24px">No se pudo cargar</h1>
    <p>${String(error?.message || error || 'Error')}</p>
    ${reintentar && html`<button class="btn" style="max-width:320px" onClick=${reintentar}>Intentar de nuevo</button>`}
  </div>`;
}

// Aplica el color de la clase a la pantalla
export function estiloClase(c) {
  const k = color(c);
  return `--clase:${k.hex};--clase-tinte:${k.tint}`;
}

// Mensaje breve que se va solo
let mostrarToast = () => {};
export function Toast() {
  const [txt, setTxt] = useState('');
  useEffect(() => {
    let t;
    mostrarToast = (m) => { setTxt(m); clearTimeout(t); t = setTimeout(() => setTxt(''), 2600); };
  }, []);
  return txt ? html`<div class="toast" role="status">${txt}</div>` : null;
}
export const toast = (m) => mostrarToast(m);

// Estado de conexión
export function useEnLinea() {
  const [on, setOn] = useState(navigator.onLine !== false);
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false);
    addEventListener('online', a); addEventListener('offline', b);
    return () => { removeEventListener('online', a); removeEventListener('offline', b); };
  }, []);
  return on;
}

// Carga de datos con reintento y recarga al volver a la app
export function useCarga(fn, deps = []) {
  const [st, setSt] = useState({ cargando: true });
  const cargar = async (silencioso) => {
    if (!silencioso) setSt((s) => ({ ...s, cargando: !s.datos }));
    try {
      const r = await fn();
      setSt({ cargando: false, ...r });
    } catch (error) {
      setSt((s) => (s.datos ? { ...s, cargando: false } : { cargando: false, error }));
    }
  };
  useEffect(() => {
    cargar();
    const vis = () => document.visibilityState === 'visible' && cargar(true);
    document.addEventListener('visibilitychange', vis);
    addEventListener('online', vis);
    return () => { document.removeEventListener('visibilitychange', vis); removeEventListener('online', vis); };
  }, deps);
  return [st, cargar];
}

// Foto de una actividad (bucket privado "material"); se pide un enlace firmado por 1 hora.
const fotosFirmadas = {};
export function FotoMaterial({ ruta, titulo, sinRed }) {
  const [url, setUrl] = useState(fotosFirmadas[ruta]?.url || null);
  const [grande, setGrande] = useState(false);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    const c = fotosFirmadas[ruta];
    if (c && Date.now() - c.t < 50 * 60000) { setUrl(c.url); return; }
    if (sinRed) return;
    sb.storage.from('material').createSignedUrl(ruta, 3600).then(({ data, error }) => {
      if (error || !data) { setFallo(true); return; }
      fotosFirmadas[ruta] = { url: data.signedUrl, t: Date.now() };
      setUrl(data.signedUrl);
    });
  }, [ruta]);
  if (!url) return html`<div class="foto-material vacia">${fallo ? 'No se pudo cargar la foto' : sinRed ? 'La foto se ve con internet' : 'Cargando foto…'}</div>`;
  return html`<button class="foto-material" aria-label="Ver foto en grande" onClick=${() => setGrande(true)}>
      <img src=${url} alt=${`Foto: ${titulo}`} loading="lazy" />
    </button>
    ${grande && html`<div class="visor" role="dialog" aria-modal="true" aria-label=${`Foto: ${titulo}`}>
      <div class="barra"><span style="font-weight:600">${titulo}</span><button class="btn-chico borde" onClick=${() => setGrande(false)}>Cerrar</button></div>
      <img src=${url} alt=${`Foto: ${titulo}`} />
    </div>`}`;
}

// Contenido de una actividad: instrucciones, foto y enlace (lo usan profe y alumnos)
export function DetalleActividad({ item, sinRed }) {
  return html`<div class="detalle">
    ${item.descripcion && html`<p class="instrucciones">${item.descripcion}</p>`}
    ${item.foto_path && html`<${FotoMaterial} ruta=${item.foto_path} titulo=${item.titulo} sinRed=${sinRed} />`}
    ${item.url && (sinRed
      ? html`<button class="btn-chico borde" disabled>Abrir enlace: sin internet</button>`
      : html`<a class="btn-chico borde enlace-actividad" href=${item.url} target="_blank" rel="noopener">${I.abrir()} Abrir ${item.fuente || fuenteDe(item.url)}</a>`)}
    ${!item.descripcion && !item.foto_path && !item.url && html`<span class="ayuda">Sin más detalles.</span>`}
  </div>`;
}

// Buscador de clases por nombre
export const coincide = (nombre, texto) => {
  const n = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return n(nombre).includes(n(texto).trim());
};
export function Buscador({ valor, cambiar }) {
  return html`<label class="buscador">
    ${I.buscar()}
    <span class="solo-lector">Buscar clase</span>
    <input type="search" placeholder="Buscar clase por nombre" value=${valor} onInput=${(e) => cambiar(e.target.value)} autocomplete="off" />
  </label>`;
}
