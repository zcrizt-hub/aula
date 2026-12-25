// Recorrido completo en el navegador: profe crea clase, alumno entra, profe acepta y publica,
// alumno entrega con foto (también sin internet), comentarios y "Quién entregó".
// Uso: node tests/e2e.mjs  (con Supabase local y `npm run dev` corriendo)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const APP = process.env.APP || 'http://127.0.0.1:5173/';
const OUT = process.env.OUT || '/tmp/capturas';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const movil = process.env.ANCHO ? { viewport: { width: +process.env.ANCHO, height: +(process.env.ALTO || 800) }, locale: 'es' } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es' };
let n = 0;
const foto = async (page, nombre) => page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${nombre}.png` });
const errores = [];

// Respuestas simuladas de la función que revisa enlaces (el contenedor no tiene internet)
async function simularRevision(ctx) {
  await ctx.route('**/functions/v1/revisar-enlace', async (route) => {
    const { url } = JSON.parse(route.request().postData());
    const r = /drive\.google/.test(url)
      ? (/publico/.test(url) ? { ok: true, problema: null, titulo: 'Guía de fracciones', fuente: 'Drive' } : { ok: false, problema: 'drive_privado', titulo: null, fuente: 'Drive' })
      : /youtu/.test(url) ? { ok: true, problema: null, titulo: 'Fracciones equivalentes', fuente: 'YouTube' }
      : { ok: true, problema: null, titulo: null, fuente: new URL(url).hostname };
    await route.fulfill({ json: r, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
}

const profeCtx = await browser.newContext(movil);
await simularRevision(profeCtx);
const profe = await profeCtx.newPage();
profe.on('pageerror', (e) => errores.push('profe: ' + e.message));

// 1. Bienvenida y cuenta
await profe.goto(APP);
await profe.getByText('Crea tu primera clase').waitFor();
await foto(profe, 'bienvenida');
await profe.getByRole('link', { name: 'Crear mi primera clase' }).click();
await profe.getByLabel('Tu correo').fill(`profe${Date.now()}@ejemplo.com`);
await profe.getByLabel('Elige una clave').fill('clave-segura-123');
await foto(profe, 'cuenta-profe');
await profe.getByRole('button', { name: 'Crear cuenta' }).click();

// 2. Primera clase
await profe.getByRole('heading', { name: 'Crea tu primera clase' }).waitFor();
await profe.getByLabel('¿Cómo se llama la clase?').fill('Matemáticas 2° B');
await profe.getByRole('radio', { name: 'Azul', exact: true }).click();
await foto(profe, 'nueva-clase');
await profe.getByRole('button', { name: 'Crear clase' }).click();
await profe.getByRole('heading', { name: '¡Clase creada!' }).waitFor();
const codigo = (await profe.locator('.codigo-btn .c').textContent()).trim();
console.log('Código:', codigo);
await foto(profe, 'clase-creada');
await profe.getByRole('link', { name: 'Ir a la clase' }).click();
await profe.getByText('Tu clase está lista').waitFor();
await foto(profe, 'mi-clase-vacia');

// 3. Alumna entra con el enlace de WhatsApp
const aluCtx = await browser.newContext(movil);
await simularRevision(aluCtx);
const alu = await aluCtx.newPage();
alu.on('pageerror', (e) => errores.push('alumna: ' + e.message));
await alu.goto(APP + '#/entrar?codigo=ZZZ-0000');
await alu.getByLabel('Tu nombre').fill('Lucía Rojas');
await alu.getByRole('button', { name: 'Pedir entrar' }).click();
await alu.getByText('No encontramos esa clase').waitFor();
await foto(alu, 'entrar-codigo-malo');
await alu.getByLabel('Código de clase').fill(codigo.toLowerCase());
await alu.getByRole('button', { name: 'Pedir entrar' }).click();
await alu.getByRole('heading', { name: 'Ya casi, Lucía' }).waitFor();
await foto(alu, 'espera');

// Otro alumno pide entrar
const matCtx = await browser.newContext(movil);
const mat = await matCtx.newPage();
await mat.goto(APP + '#/entrar?codigo=' + codigo);
await mat.getByLabel('Tu nombre').fill('Mateo Gómez');
await mat.getByRole('button', { name: 'Pedir entrar' }).click();
await mat.getByRole('heading', { name: 'Ya casi, Mateo' }).waitFor();

// 4. Profe acepta
await profe.reload();
await profe.getByText('2 alumnos quieren entrar').waitFor();
await foto(profe, 'solicitudes');
await profe.locator('.persona', { hasText: 'Lucía' }).getByRole('button', { name: 'Aceptar' }).click();
await profe.locator('.persona', { hasText: 'Mateo' }).getByRole('button', { name: 'Aceptar' }).click();
await profe.getByText('alumnos quieren entrar').waitFor({ state: 'detached' });

// La alumna pasa sola a Mis tareas
await alu.getByRole('heading', { name: 'Mis tareas' }).waitFor({ timeout: 15000 });
await foto(alu, 'mis-tareas-vacia');

// 5. Profe agrega un Drive privado (bloquea publicar), lo arregla y publica tarea
const png = await profe.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 2000; c.height = 1500;
  const g = c.getContext('2d'); for (let i = 0; i < 60; i++) { g.fillStyle = `hsl(${i * 6},60%,${30 + (i % 5) * 10}%)`; g.fillRect((i * 97) % 2000, (i * 53) % 1500, 300, 200); }
  g.fillStyle = '#000'; g.font = '120px sans-serif'; g.fillText('Página 34', 300, 700);
  return c.toDataURL('image/jpeg', 0.95);
});
writeFileSync('/tmp/foto-prueba.jpg', Buffer.from(png.split(',')[1], 'base64'));
const nueva = async () => { await profe.getByRole('link', { name: 'Nueva actividad' }).click(); await profe.getByRole('heading', { name: 'Nueva actividad' }).waitFor(); };
const publicada = async () => {
  await profe.getByRole('heading', { name: '¡Publicada!' }).waitFor();
  const href = await profe.getByRole('link', { name: 'Avisar al grupo' }).getAttribute('href');
  await profe.getByRole('link', { name: 'Volver a la clase' }).click();
  return decodeURIComponent(href);
};
await nueva();
await profe.getByRole('button', { name: /^Enlace/ }).click();
await profe.getByLabel('Enlace', { exact: true }).fill('https://drive.google.com/file/d/privado');
await profe.getByText('Este Drive es privado').waitFor();
await foto(profe, 'agregar-drive-privado');
await profe.getByLabel('Enlace', { exact: true }).fill('https://drive.google.com/file/d/publico');
await profe.getByText('Abre bien').waitFor();
await profe.getByLabel('Título').fill('Problemas de repaso');
await profe.getByRole('button', { name: 'Mañana' }).click();
await foto(profe, 'agregar-tarea');
await profe.getByRole('button', { name: 'Publicar tarea' }).click();
const aviso = await publicada();
console.log('Aviso de WhatsApp:', aviso.replace('https://wa.me/?text=', ''));
if (!/#\/ver\/[0-9a-f-]{36}\?c=/.test(aviso)) throw new Error('El aviso no trae enlace directo');
await profe.getByText('Problemas de repaso').waitFor();

// Material de YouTube
await nueva();
await profe.getByRole('button', { name: /^Enlace/ }).click();
await profe.getByLabel('Enlace', { exact: true }).fill('youtu.be/fracciones');
await profe.getByText('Abre bien').waitFor();
await profe.getByRole('radio', { name: /Material/ }).click();
await profe.getByRole('button', { name: 'Publicar material' }).click();
await publicada();
await profe.getByText('Fracciones equivalentes').waitFor();

// Tarea que queda con enlace roto
await nueva();
await profe.getByRole('button', { name: /^Enlace/ }).click();
await profe.getByLabel('Enlace', { exact: true }).fill('https://ejemplo.com/pagina34');
await profe.getByText('Abre bien').waitFor();
await profe.getByLabel('Título').fill('Ejercicios pág. 34');
await profe.getByRole('button', { name: 'Publicar tarea' }).click();
await publicada();
await profe.getByText('Ejercicios pág. 34').waitFor();

// Tarea sin enlace: texto y foto de la pizarra
await nueva();
await profe.getByLabel('Título').fill('Copiar la pizarra');
await profe.getByLabel(/Instrucciones/).fill('Copien en el cuaderno lo de la pizarra y resuelvan los 3 problemas.');
await profe.locator('input[type=file]').setInputFiles('/tmp/foto-prueba.jpg');
await profe.getByText('Foto lista').waitFor();
await profe.getByRole('button', { name: 'En 1 semana' }).click();
await foto(profe, 'nueva-actividad-texto-foto');
await profe.getByRole('button', { name: 'Publicar tarea' }).click();
await profe.getByRole('heading', { name: '¡Publicada!' }).waitFor();
await foto(profe, 'publicada-avisar');
const avisoPizarra = await publicada();
await profe.getByText('Copiar la pizarra').waitFor();
await foto(profe, 'mi-clase-con-items');

// La alumna abre el enlace directo del aviso de WhatsApp
await alu.goto(avisoPizarra.match(/https?:\/\/\S+#\/ver\/\S+/)[0]);
await alu.getByRole('heading', { name: 'Entregar tarea' }).waitFor();
await alu.getByText('Copien en el cuaderno').waitFor();
await alu.waitForFunction(() => document.querySelector('.foto-material img')?.naturalWidth > 0, null, { timeout: 15000 });
await foto(alu, 'entregar-tarea-con-foto-del-profe');

// 6. Alumna ve y entrega con foto
await alu.evaluate(() => { location.hash = '#/alumno/tareas'; });
await alu.getByText('Problemas de repaso').waitFor();
await foto(alu, 'mis-tareas');
await alu.locator('article', { hasText: 'Problemas de repaso' }).getByRole('link', { name: 'Entregar' }).click();
await alu.getByRole('heading', { name: 'Entregar tarea' }).waitFor();
await alu.locator('input[type=file]').setInputFiles('/tmp/foto-prueba.jpg');
await alu.getByText('Foto lista').waitFor();
const tam = await alu.locator('.foto-prev .ayuda').textContent();
console.log('Foto comprimida:', tam);
await foto(alu, 'entregar-foto');
await alu.getByRole('button', { name: 'Entregar' }).click();
await alu.getByRole('heading', { name: '¡Entregado!' }).waitFor();
await foto(alu, 'entregado');
await alu.getByRole('link', { name: 'Volver a mis tareas' }).click();

// 7. Comentario de la alumna
await alu.locator('article', { hasText: 'Ejercicios pág. 34' }).getByRole('link', { name: 'Entregar' }).click();
await alu.getByRole('link', { name: /duda/ }).click();
await alu.getByLabel('Escribe un comentario').fill('¿Hay que hacer también la 5?');
await alu.getByRole('button', { name: 'Enviar comentario' }).click();
await alu.getByText('¿Hay que hacer también la 5?').waitFor();

// 8. Sin internet: entrega guardada y enviada al volver
await alu.goto(APP + '#/alumno/tareas');
await alu.getByText('Ejercicios pág. 34').waitFor();
await aluCtx.setOffline(true);
await alu.locator('article', { hasText: 'Ejercicios pág. 34' }).getByRole('link', { name: 'Entregar' }).click();
await alu.getByRole('radio', { name: 'Pegar enlace' }).click();
await alu.getByLabel(/Enlace a tu trabajo/).fill('docs.google.com/document/d/lucia');
await foto(alu, 'entregar-sin-internet');
await alu.getByRole('button', { name: 'Guardar y enviar después' }).click();
await alu.getByRole('heading', { name: 'Entrega guardada' }).waitFor();
await alu.getByRole('link', { name: 'Volver a mis tareas' }).click();
await alu.getByText('Sin internet', { exact: true }).waitFor();
await foto(alu, 'mis-tareas-sin-internet');
await aluCtx.setOffline(false);
await alu.getByText('Tu entrega guardada se envió').waitFor({ timeout: 15000 });
await alu.getByText('2 de 3').waitFor({ timeout: 10000 });
await foto(alu, 'mis-tareas-al-dia');

// 9. Profe: quién entregó, ver foto, comentarios, enlace roto y arreglar
await profe.reload();
await profe.getByText('2 de 2 entregaron').first().waitFor().catch(() => {});
await profe.locator('a.tarjeta', { hasText: 'Problemas de repaso' }).click();
await profe.getByRole('tab', { name: /Faltan/ }).waitFor();
await foto(profe, 'quien-entrego-faltan');
await profe.getByRole('tab', { name: /Entregaron/ }).click();
await foto(profe, 'quien-entrego');
await profe.getByRole('button', { name: 'Marcar como revisado: Lucía Rojas' }).click();
await profe.getByRole('button', { name: 'Revisado: Lucía Rojas' }).waitFor();
await foto(profe, 'quien-entrego-revisado');
await profe.getByRole('button', { name: 'Ver entrega de Lucía Rojas' }).click();
await profe.locator('.visor img').waitFor();
await profe.waitForFunction(() => document.querySelector('.visor img')?.naturalWidth > 0);
const ancho = await profe.locator('.visor img').evaluate((i) => i.naturalWidth);
console.log('Ancho de la foto guardada:', ancho);
await foto(profe, 'ver-foto');
await profe.getByRole('button', { name: 'Cerrar' }).click();
await profe.goto(APP + '#/profe'); await profe.locator('.cuadro-clase', { hasText: 'Matemáticas' }).click();
await profe.locator('a.tarjeta', { hasText: 'Ejercicios pág. 34' }).click();
await profe.locator('a[href^="#/c/"]').click();
await profe.getByText('¿Hay que hacer también la 5?').waitFor();
await profe.getByLabel('Escribe un comentario').fill('Sí, la 5 también.');
await profe.getByRole('button', { name: 'Enviar comentario' }).click();
await profe.getByText('Sí, la 5 también.').waitFor();
await foto(profe, 'comentarios-profe');

// Simular que el enlace de la pág. 34 dejó de abrir
const idRoto = await profe.evaluate(() => location.hash.split('/')[2]);
await profe.evaluate(async (id) => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('sb-') && x.endsWith('-auth-token'));
  const tok = JSON.parse(localStorage.getItem(k)).access_token;
  await fetch('http://127.0.0.1:54321/rest/v1/items?id=eq.' + id, { method: 'PATCH', headers: { apikey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ problema: 'drive_privado', revisado_en: new Date().toISOString() }) });
}, idRoto);
await profe.goto(APP + '#/profe'); await profe.locator('.cuadro-clase', { hasText: 'Matemáticas' }).click();
await profe.getByText('Un enlace no abre').waitFor();
await foto(profe, 'mi-clase-enlace-roto');
await profe.getByRole('link', { name: 'Arreglar' }).click();
await profe.getByRole('heading', { name: 'Editar actividad' }).waitFor();
await profe.getByText('Abre bien').waitFor();
await profe.getByRole('button', { name: 'Guardar cambios' }).click();
await profe.getByText('Cambios guardados').waitFor();
await profe.getByRole('tab', { name: /Faltan/ }).waitFor();
await profe.getByRole('button', { name: 'Volver a la clase' }).click();
await profe.getByRole('link', { name: 'Nueva actividad' }).waitFor();
await profe.getByText('Un enlace no abre').waitFor({ state: 'detached' });

// Mis clases (cuadros): crear otra con el botón +
await profe.evaluate(() => { location.hash = '#/profe'; });
await profe.getByRole('link', { name: 'Crear una clase nueva' }).click();
await profe.getByLabel('¿Cómo se llama la clase?').fill('Inglés básico');
await profe.getByRole('radio', { name: 'Morado' }).click();
await profe.getByRole('button', { name: 'Crear clase' }).click();
await profe.getByRole('heading', { name: '¡Clase creada!' }).waitFor();
await profe.evaluate(() => { location.hash = '#/profe'; });
await profe.locator('.cuadro-clase', { hasText: 'Inglés básico' }).waitFor();
await foto(profe, 'mis-clases-profe');
await profe.getByPlaceholder('Buscar clase por nombre').fill('ingles');
await profe.locator('.cuadro-clase', { hasText: 'Matemáticas' }).waitFor({ state: 'detached' });
await profe.locator('.cuadro-clase', { hasText: 'Inglés básico' }).waitFor();
await foto(profe, 'buscar-clase');
await profe.getByPlaceholder('Buscar clase por nombre').fill('');
await alu.evaluate(() => { location.hash = '#/alumno'; });
await alu.locator('.cuadro-clase').first().waitFor();
await foto(alu, 'mis-clases-alumno');
if (await alu.locator('.boton-mas').count()) throw new Error('El alumno no debe tener botón +');
await alu.locator('.cuadro-clase').first().click();
await alu.getByRole('heading', { name: 'Mis tareas' }).waitFor();
await profe.locator('.cuadro-clase', { hasText: 'Matemáticas' }).click();
await profe.getByRole('link', { name: 'Mis clases' }).waitFor();

// La alumna ve que su entrega fue revisada
await alu.evaluate(() => { location.hash = '#/alumno/tareas'; });
await alu.locator('.hecha', { hasText: 'Problemas de repaso' }).getByText('Revisado').waitFor({ timeout: 10000 });
await foto(alu, 'mis-tareas-revisado');

// Ajustes de la clase
await profe.getByRole('button', { name: 'Ajustes de la clase' }).click();
await foto(profe, 'ajustes-clase');

await profe.keyboard.press('Escape');
await profe.getByRole('dialog').waitFor({ state: 'detached' });

// Seleccionar y eliminar una tarea ya entregada (con foto)
await profe.getByRole('button', { name: 'Ajustes de la clase' }).click();
await profe.getByRole('button', { name: 'Elegir actividades para eliminar' }).click();
await profe.getByRole('checkbox', { name: /Problemas de repaso/ }).click();
await foto(profe, 'seleccionar-para-eliminar');
await profe.getByRole('button', { name: 'Eliminar (1)' }).click();
await profe.getByText(/También se borra/).waitFor();
await foto(profe, 'confirmar-eliminar');
await profe.getByRole('button', { name: 'Sí, eliminar' }).click();
await profe.getByText('Actividad eliminada').waitFor();
await profe.locator('a.tarjeta', { hasText: 'Problemas de repaso' }).waitFor({ state: 'detached' });
const quedan = await profe.evaluate(async () => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('sb-') && x.endsWith('-auth-token'));
  const tok = JSON.parse(localStorage.getItem(k)).access_token;
  const r = await fetch('http://127.0.0.1:54321/storage/v1/object/list/entregas', { method: 'POST', headers: { apikey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: location.hash.split('/')[3] + '/', limit: 100 }) });
  return (await r.json()).length;
});
console.log('Carpetas de fotos que quedan en la clase:', quedan);

// Mantener presionada (o clic derecho) una actividad también la elige
await profe.locator('a.tarjeta', { hasText: 'Copiar la pizarra' }).click({ button: 'right' });
await profe.getByText('1 elegida').waitFor();
await foto(profe, 'elegir-presionando');
await profe.getByRole('button', { name: 'Terminar de elegir' }).click();
await profe.getByText('1 elegida').waitFor({ state: 'detached' });

// Limpieza: una tarea vencida hace más de 3 semanas
await profe.evaluate(async () => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('sb-') && x.endsWith('-auth-token'));
  const tok = JSON.parse(localStorage.getItem(k)).access_token;
  const clase = location.hash.split('/')[3];
  await fetch('http://127.0.0.1:54321/rest/v1/items', { method: 'POST', headers: { apikey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH', Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ clase_id: clase, tipo: 'tarea', titulo: 'Tarea de noviembre', descripcion: 'Vieja', vence: '2026-11-01' }) });
});
await profe.reload();
await profe.getByText('1 actividad vieja').waitFor();
await foto(profe, 'limpiar-viejas');
await profe.getByRole('button', { name: 'Limpiar' }).click();
await foto(profe, 'limpiar-elegidas');
await profe.getByRole('button', { name: 'Eliminar (1)' }).click();
await profe.getByRole('button', { name: 'Sí, eliminar' }).click();
await profe.getByText('Actividad eliminada').waitFor();
await profe.locator('a.tarjeta', { hasText: 'Tarea de noviembre' }).waitFor({ state: 'detached' });

// Eliminar una clase entera (fin de curso)
await profe.evaluate(() => { location.hash = '#/profe'; });
await profe.locator('.cuadro-clase', { hasText: 'Inglés básico' }).click();
await profe.getByRole('button', { name: 'Ajustes de la clase' }).click();
await profe.getByRole('button', { name: 'Eliminar esta clase' }).click();
await foto(profe, 'confirmar-eliminar-clase');
await profe.getByRole('button', { name: 'Sí, eliminar la clase' }).click();
await profe.getByText('Clase «Inglés básico» eliminada').waitFor();
await profe.locator('.cuadro-clase', { hasText: 'Inglés básico' }).waitFor({ state: 'detached' });
await profe.locator('.cuadro-clase', { hasText: 'Matemáticas' }).click();
await profe.getByRole('link', { name: 'Nueva actividad' }).waitFor();

// Profe sin internet
await profeCtx.setOffline(true);

await profe.waitForTimeout(1500);
await foto(profe, 'mi-clase-sin-internet');

console.log('Errores de página:', errores.length ? errores : 'ninguno');
await browser.close();
