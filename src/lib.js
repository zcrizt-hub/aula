import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY;
export const configurado = !!(SUPABASE_URL && SUPABASE_KEY);

export const sb = configurado
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

// ---------- Colores de clase (sin naranja: el naranja es solo para lo urgente) ----------
export const COLORES = {
  teal: { label: 'Verde azulado', hex: '#0F766E', tint: '#E8F5F3' },
  azul: { label: 'Azul', hex: '#1D4ED8', tint: '#E7EEFD' },
  morado: { label: 'Morado', hex: '#6D28D9', tint: '#EFE9FC' },
  verde: { label: 'Verde', hex: '#15803D', tint: '#E7F5EC' },
  fucsia: { label: 'Fucsia', hex: '#A21CAF', tint: '#F8E8FA' },
  pizarra: { label: 'Pizarra', hex: '#334155', tint: '#EBEEF2' },
};
export const color = (c) => COLORES[c] || COLORES.teal;

// ---------- Navegación ----------
export const ir = (ruta) => { location.hash = ruta; };
export const atras = (porDefecto) => {
  if (history.length > 1 && sessionStorage.getItem('navego')) history.back();
  else ir(porDefecto);
};

// ---------- Fechas ----------
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const hoyISO = () => aISO(new Date());
export function aISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function deISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function diasHasta(iso) {
  const hoy = deISO(hoyISO());
  return Math.round((deISO(iso) - hoy) / 86400000);
}
export function sumarDias(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return aISO(d);
}
export function proximoViernes() {
  const dow = new Date().getDay();
  return sumarDias(((5 - dow + 7) % 7) || 7);
}
function fechaCorta(d) {
  return `${d.getDate()} de ${MESES[d.getMonth()]}`;
}
export function textoVence(iso) {
  if (!iso) return 'Sin fecha';
  const n = diasHasta(iso);
  const d = deISO(iso);
  if (n === 0) return 'Vence hoy';
  if (n === 1) return 'Vence mañana';
  if (n > 1 && n < 7) return `Vence el ${DIAS[d.getDay()]}`;
  if (n >= 7) return `Vence el ${fechaCorta(d)}`;
  if (n === -1) return 'Venció ayer';
  if (n > -7) return `Venció el ${DIAS[d.getDay()]}`;
  return `Venció el ${fechaCorta(d)}`;
}
export const urgente = (iso) => iso && diasHasta(iso) <= 1;
export function cuando(ts) {
  const d = new Date(ts);
  const n = -diasHasta(aISO(d));
  const hora = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  if (n === 0) return `hoy ${hora}`;
  if (n === 1) return `ayer ${hora}`;
  if (n < 7) return `el ${DIAS[d.getDay()]}`;
  return `el ${fechaCorta(d)}`;
}
export function diaCorto(ts) {
  const d = new Date(ts);
  const n = -diasHasta(aISO(d));
  if (n === 0) return 'hoy';
  if (n === 1) return 'ayer';
  if (n < 7) return DIAS[d.getDay()];
  return fechaCorta(d);
}
export const horaGuardado = (t) => new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

// ---------- Textos ----------
export const iniciales = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
export const primerNombre = (n) => (n || '').trim().split(/\s+/)[0];
export function fuenteDe(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, '');
    if (/(^|\.)youtube\.com$|^youtu\.be$/.test(h)) return 'YouTube';
    if (h === 'drive.google.com') return 'Drive';
    if (h === 'docs.google.com') {
      if (u.pathname.startsWith('/spreadsheets')) return 'Hoja de Drive';
      if (u.pathname.startsWith('/presentation')) return 'Presentación de Drive';
      if (u.pathname.startsWith('/forms')) return 'Formulario';
      return 'Documento de Drive';
    }
    return h;
  } catch { return ''; }
}
export const esDrive = (url) => /(^|\/\/)(drive|docs)\.google\.com/.test(url || '');
export const urlValida = (s) => /^https?:\/\/[^\s.]+\.[^\s]+$/i.test((s || '').trim());
export function normalizarUrl(s) {
  s = (s || '').trim();
  if (s && !/^https?:\/\//i.test(s) && /^[^\s]+\.[^\s]+$/.test(s)) s = 'https://' + s;
  return s;
}
export const enlaceApp = () => location.origin + location.pathname;

// ---------- Revisar enlace (función en Supabase) ----------
export async function revisarEnlace(url) {
  try {
    const { data, error } = await sb.functions.invoke('revisar-enlace', { body: { url } });
    if (error) throw error;
    return data;
  } catch {
    return null; // no se pudo comprobar: la app deja publicar igual
  }
}

// ---------- Sin internet: lista guardada ----------
export const enLinea = () => navigator.onLine !== false;
export function guardarCache(clave, datos) {
  try { localStorage.setItem('cache:' + clave, JSON.stringify({ t: Date.now(), datos })); } catch { /* lleno */ }
}
export function leerCache(clave) {
  try { return JSON.parse(localStorage.getItem('cache:' + clave)); } catch { return null; }
}
// Ejecuta fn; si falla por falta de red, devuelve lo guardado.
export async function conCache(clave, fn) {
  try {
    const datos = await fn();
    guardarCache(clave, datos);
    return { datos, guardadoEn: null };
  } catch (e) {
    const c = leerCache(clave);
    if (c && (!enLinea() || esErrorDeRed(e))) return { datos: c.datos, guardadoEn: c.t };
    throw e;
  }
}
export const esErrorDeRed = (e) => !enLinea() || /fetch|network|Failed|Load failed/i.test(String(e?.message || e));
export const q = async (promesa) => {
  const { data, error } = await promesa;
  if (error) throw error;
  return data;
};

// ---------- Entregas pendientes (se envían al volver la conexión) ----------
const COLA = 'cola_entregas';
export const leerCola = () => { try { return JSON.parse(localStorage.getItem(COLA)) || []; } catch { return []; } };
const escribirCola = (c) => localStorage.setItem(COLA, JSON.stringify(c));
export function encolar(entrega) {
  const c = leerCola().filter((e) => e.itemId !== entrega.itemId);
  c.push({ ...entrega, guardadaEn: Date.now() });
  escribirCola(c);
}
export async function enviarEntrega({ itemId, claseId, tipo, url, foto }) {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error('Sin sesión');
  let foto_path = null;
  if (tipo === 'foto') {
    foto_path = `${claseId}/${itemId}/${user.id}.jpg`;
    const blob = foto instanceof Blob ? foto : await (await fetch(foto)).blob();
    const { error } = await sb.storage.from('entregas').upload(foto_path, blob, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
  }
  await q(sb.from('entregas').upsert({
    item_id: itemId, clase_id: claseId, alumno_id: user.id, tipo,
    url: tipo === 'enlace' ? url : null, foto_path,
  }));
}
let enCurso = null;
// Envía las entregas guardadas. Si ya se están enviando, devuelve el mismo resultado.
export function vaciarCola() {
  if (enCurso) return enCurso;
  if (!enLinea() || !sb || !leerCola().length) return Promise.resolve(0);
  enCurso = (async () => {
    let enviadas = 0;
    for (const e of leerCola()) {
      try {
        await enviarEntrega(e);
        escribirCola(leerCola().filter((x) => x.itemId !== e.itemId));
        enviadas++;
      } catch (err) {
        if (esErrorDeRed(err)) break;
        // Error permanente (por ejemplo, la tarea se borró): se descarta.
        escribirCola(leerCola().filter((x) => x.itemId !== e.itemId));
      }
    }
    return enviadas;
  })().finally(() => { enCurso = null; });
  return enCurso;
}

// ---------- Foto en baja calidad ----------
export async function comprimirFoto(archivo, lado = 1280, calidad = 0.6) {
  const bmp = await cargarImagen(archivo);
  const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * escala), h = Math.round(bmp.height * escala);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
  let q2 = calidad, blob;
  do {
    blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q2));
    q2 -= 0.15;
  } while (blob.size > 400_000 && q2 > 0.2);
  return blob;
}
async function cargarImagen(archivo) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { /* sigue */ }
  }
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = URL.createObjectURL(archivo);
  });
}
export const aDataUrl = (blob) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
export const kb = (n) => `${Math.max(1, Math.round(n / 1024))} KB`;

// ---------- Copiar y compartir ----------
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch {
    const t = document.createElement('textarea');
    t.value = texto; document.body.appendChild(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}
export const whatsapp = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;

// Enlace directo a una actividad, para pegar en el grupo de WhatsApp
export const enlaceActividad = (item, clase) => `${enlaceApp()}#/ver/${item.id}?c=${clase.codigo}`;
export function mensajeAviso(item, clase) {
  const que = item.tipo === 'tarea' ? `Nueva tarea en ${clase.nombre}` : `Nuevo material en ${clase.nombre}`;
  const fecha = item.tipo === 'tarea' && item.vence ? `\n${textoVence(item.vence)}.` : '';
  return `📌 ${que}: «${item.titulo}»${fecha}\nÁbrela aquí: ${enlaceActividad(item, clase)}`;
}
