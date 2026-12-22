// Prueba de punta a punta de la base de datos y la seguridad contra Supabase local.
// Uso: SUPABASE_URL=... SUPABASE_KEY=<publishable> node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const KEY = process.env.SUPABASE_KEY;
const nuevo = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };

const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');

test('flujo completo con permisos', async () => {
  const sufijo = Date.now();
  const profe = nuevo();
  ok(await profe.auth.signUp({ email: `profe${sufijo}@ejemplo.com`, password: 'clave-segura-123' }));
  const clase = ok(await profe.rpc('crear_clase', { p_nombre: 'Matemáticas 2° B', p_color: 'azul' }));
  assert.match(clase.codigo, /^MAT-\d{4}$/);

  // Otro profe no ve la clase
  const otroProfe = nuevo();
  ok(await otroProfe.auth.signUp({ email: `otro${sufijo}@ejemplo.com`, password: 'clave-segura-123' }));
  assert.equal(ok(await otroProfe.from('clases').select()).length, 0);

  // Alumno anónimo: no puede crear clases
  const lucia = nuevo();
  ok(await lucia.auth.signInAnonymously());
  assert.ok((await lucia.rpc('crear_clase', { p_nombre: 'Hack' })).error);
  // Código mal escrito
  assert.ok((await lucia.rpc('pedir_entrar', { p_codigo: 'ZZZ-0000', p_nombre: 'Lucía' })).error);
  // Código en minúsculas y sin guion funciona
  const pedido = ok(await lucia.rpc('pedir_entrar', { p_codigo: clase.codigo.toLowerCase().replace('-', ''), p_nombre: 'Lucía R.' }));
  assert.equal(pedido[0].estado, 'pendiente');
  assert.equal(pedido[0].nombre, 'Matemáticas 2° B');

  // Pendiente: no ve items, no se puede aceptar sola
  const item = ok(await profe.from('items').insert({ clase_id: clase.id, tipo: 'tarea', titulo: 'Ejercicios pág. 34', url: 'https://youtu.be/x', vence: '2026-12-25' }).select().single());
  assert.equal(ok(await lucia.from('items').select()).length, 0);
  const auto = await lucia.from('miembros').update({ estado: 'aceptado' }).eq('clase_id', clase.id).select();
  assert.equal((auto.data || []).length, 0);

  // Profe ve la solicitud y acepta
  const solicitudes = ok(await profe.from('miembros').select().eq('estado', 'pendiente'));
  assert.equal(solicitudes.length, 1);
  ok(await profe.from('miembros').update({ estado: 'aceptado' }).eq('clase_id', clase.id).eq('alumno_id', solicitudes[0].alumno_id));
  assert.equal(ok(await lucia.from('items').select()).length, 1);

  // Alumno no puede crear items
  assert.ok((await lucia.from('items').insert({ clase_id: clase.id, tipo: 'material', titulo: 'x', url: 'https://a.b' })).error);

  // Entrega con enlace
  const uid = (await lucia.auth.getUser()).data.user.id;
  ok(await lucia.from('entregas').upsert({ item_id: item.id, clase_id: clase.id, alumno_id: uid, tipo: 'enlace', url: 'https://docs.google.com/d/1' }));

  // Entrega con foto
  const ruta = `${clase.id}/${item.id}/${uid}.jpg`;
  ok(await lucia.storage.from('entregas').upload(ruta, jpeg, { contentType: 'image/jpeg', upsert: true }));
  ok(await lucia.from('entregas').upsert({ item_id: item.id, clase_id: clase.id, alumno_id: uid, tipo: 'foto', foto_path: ruta, url: null }));

  // Otro alumno aceptado (Mateo) no ve la entrega de Lucía ni puede leer su foto ni subir con su nombre
  const mateo = nuevo();
  ok(await mateo.auth.signInAnonymously());
  ok(await mateo.rpc('pedir_entrar', { p_codigo: clase.codigo, p_nombre: 'Mateo' }));
  const mid = (await mateo.auth.getUser()).data.user.id;
  ok(await profe.from('miembros').update({ estado: 'aceptado' }).eq('alumno_id', mid));
  assert.equal(ok(await mateo.from('entregas').select()).length, 0);
  assert.equal(ok(await mateo.from('miembros').select()).length, 1, 'solo ve su propia fila');
  assert.ok((await mateo.storage.from('entregas').download(ruta)).error);
  assert.ok((await mateo.storage.from('entregas').upload(ruta, jpeg, { contentType: 'image/jpeg', upsert: true })).error);
  assert.ok((await mateo.from('entregas').insert({ item_id: item.id, clase_id: clase.id, alumno_id: uid, tipo: 'enlace', url: 'https://x.y' })).error);

  // Profe ve la entrega y la foto
  const entregas = ok(await profe.from('entregas').select());
  assert.equal(entregas.length, 1);
  assert.equal(entregas[0].tipo, 'foto');
  ok(await profe.storage.from('entregas').createSignedUrl(ruta, 60));
  // Otro profe no
  assert.ok((await otroProfe.storage.from('entregas').download(ruta)).error);
  assert.equal(ok(await otroProfe.from('entregas').select()).length, 0);

  // Comentarios: el nombre lo pone el servidor
  ok(await mateo.from('comentarios').insert({ item_id: item.id, clase_id: clase.id, texto: '¿La 5 también?', autor_nombre: 'Profe' }));
  ok(await profe.from('comentarios').insert({ item_id: item.id, clase_id: clase.id, texto: 'Sí, la 5 también.' }));
  const hilo = ok(await lucia.from('comentarios').select().order('creado_en'));
  assert.deepEqual(hilo.map((c) => [c.autor_nombre, c.es_profe]), [['Mateo', false], ['Profe', true]]);

  // Un alumno rechazado deja de ver la clase
  const intruso = nuevo();
  ok(await intruso.auth.signInAnonymously());
  ok(await intruso.rpc('pedir_entrar', { p_codigo: clase.codigo, p_nombre: 'X' }));
  assert.equal(ok(await intruso.from('clases').select()).length, 1);
  const iid = (await intruso.auth.getUser()).data.user.id;
  ok(await profe.from('miembros').update({ estado: 'rechazado' }).eq('alumno_id', iid));
  assert.equal(ok(await intruso.from('clases').select()).length, 0);
  assert.equal(ok(await intruso.from('comentarios').select()).length, 0);

  // Sin sesión no se ve nada
  const anonimo = nuevo();
  assert.equal((await anonimo.from('clases').select()).data?.length ?? 0, 0);
});

test('actividades sin enlace, fotos de material y revisado', async () => {
  const sufijo = Date.now();
  const profe = nuevo();
  ok(await profe.auth.signUp({ email: `p2${sufijo}@ejemplo.com`, password: 'clave-segura-123' }));
  const clase = ok(await profe.rpc('crear_clase', { p_nombre: 'Lenguaje' }));
  const item = ok(await profe.from('items').insert({ clase_id: clase.id, tipo: 'tarea', titulo: 'Pág. 34', descripcion: 'Ejercicios 1 al 5', vence: '2026-12-30' }).select().single());
  assert.equal(item.url, null);
  const ruta = `${clase.id}/${item.id}.jpg`;
  ok(await profe.storage.from('material').upload(ruta, jpeg, { contentType: 'image/jpeg' }));
  ok(await profe.from('items').update({ foto_path: ruta }).eq('id', item.id));

  const ana = nuevo(); ok(await ana.auth.signInAnonymously());
  ok(await ana.rpc('pedir_entrar', { p_codigo: clase.codigo, p_nombre: 'Ana' }));
  // Pendiente: no ve la foto del material
  assert.ok((await ana.storage.from('material').download(ruta)).error);
  const aid = (await ana.auth.getUser()).data.user.id;
  ok(await profe.from('miembros').update({ estado: 'aceptado' }).eq('alumno_id', aid));
  ok(await ana.storage.from('material').download(ruta));
  assert.ok((await ana.storage.from('material').upload(`${clase.id}/x.jpg`, jpeg, { contentType: 'image/jpeg' })).error, 'alumno no sube material');

  ok(await ana.from('entregas').insert({ item_id: item.id, clase_id: clase.id, alumno_id: aid, tipo: 'enlace', url: 'https://docs.google.com/a' }));
  // El alumno no puede marcarse revisado
  assert.ok((await ana.rpc('marcar_revisada', { p_item: item.id, p_alumnos: [aid] })).error);
  // El profe marca revisado sin cambiar la entrega
  assert.equal(ok(await profe.rpc('marcar_revisada', { p_item: item.id, p_alumnos: [aid] })), 1);
  let e = ok(await ana.from('entregas').select().single());
  assert.ok(e.revisada_en); assert.equal(e.url, 'https://docs.google.com/a');
  // Si el alumno entrega de nuevo, se quita el revisado
  ok(await ana.from('entregas').upsert({ item_id: item.id, clase_id: clase.id, alumno_id: aid, tipo: 'enlace', url: 'https://docs.google.com/b' }));
  e = ok(await ana.from('entregas').select().single());
  assert.equal(e.revisada_en, null);

  // Otro profe no puede marcar
  const otro = nuevo(); ok(await otro.auth.signUp({ email: `p3${sufijo}@ejemplo.com`, password: 'clave-segura-123' }));
  assert.ok((await otro.rpc('marcar_revisada', { p_item: item.id, p_alumnos: [aid] })).error);

  // El profe puede borrar la clase entera
  ok(await profe.storage.from('material').remove([ruta]));
  ok(await profe.from('clases').delete().eq('id', clase.id));
  assert.equal(ok(await ana.from('items').select()).length, 0);
});
