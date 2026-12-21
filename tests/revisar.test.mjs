// Prueba la lógica de revisar-enlace con respuestas simuladas (sin internet).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisar, fuenteDe } from '../supabase/functions/revisar-enlace/index.ts';

const resp = (status, { url, body = '', type = 'text/html' } = {}) => {
  const r = new Response(body, { status, headers: { 'content-type': type } });
  Object.defineProperty(r, 'url', { value: url });
  return r;
};

test('Drive privado redirige al inicio de sesión', async () => {
  const f = async (u) => resp(200, { url: 'https://accounts.google.com/ServiceLogin?continue=' + u });
  const r = await revisar('https://drive.google.com/file/d/abc/view', f);
  assert.deepEqual([r.ok, r.problema, r.fuente], [false, 'drive_privado', 'Drive']);
});

test('Drive público da título', async () => {
  const f = async (u) => resp(200, { url: u, body: '<title>Guía de fracciones.pdf - Google Drive</title>' });
  const r = await revisar('https://drive.google.com/file/d/abc/view', f);
  assert.deepEqual([r.ok, r.titulo], [true, 'Guía de fracciones.pdf']);
});

test('YouTube usa oEmbed', async () => {
  const f = async () => resp(200, { body: JSON.stringify({ title: 'Fracciones equivalentes' }), type: 'application/json' });
  const r = await revisar('https://youtu.be/xyz', f);
  assert.deepEqual([r.ok, r.titulo, r.fuente], [true, 'Fracciones equivalentes', 'YouTube']);
  const r2 = await revisar('https://youtu.be/xyz', async () => resp(404));
  assert.equal(r2.problema, 'no_abre');
});

test('Página caída o red privada', async () => {
  assert.equal((await revisar('https://ejemplo.com/x', async () => resp(404, { url: 'https://ejemplo.com/x' }))).problema, 'no_abre');
  assert.equal((await revisar('http://192.168.1.1/admin', async () => { throw new Error('no'); })).problema, 'no_abre');
  assert.equal((await revisar('no es url')).problema, 'no_abre');
  assert.equal(fuenteDe(new URL('https://docs.google.com/spreadsheets/d/1')), 'Hoja de Drive');
});
