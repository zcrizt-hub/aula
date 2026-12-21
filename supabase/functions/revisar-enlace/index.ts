// Comprueba que un enlace abre para cualquiera (sin iniciar sesión).
// Detecta Drive/Docs privados y videos de YouTube que no existen o son privados.
// Entrada: { url }  ·  Salida: { ok, problema: null | 'drive_privado' | 'no_abre', titulo, fuente }

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export function fuenteDe(u: URL): string {
  const h = u.hostname.replace(/^www\./, '');
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(h)) return 'YouTube';
  if (h === 'drive.google.com') return 'Drive';
  if (h === 'docs.google.com') {
    if (u.pathname.startsWith('/spreadsheets')) return 'Hoja de Drive';
    if (u.pathname.startsWith('/presentation')) return 'Presentación de Drive';
    if (u.pathname.startsWith('/forms')) return 'Formulario';
    return 'Documento de Drive';
  }
  if (h === 'forms.gle') return 'Formulario';
  return h;
}

function hostPrivado(h: string): boolean {
  return h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.includes(':') || h === '[::1]';
}

function tituloHtml(html: string): string | null {
  const m = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (!m) return null;
  return m[1]
    .replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+-\s+Google (Drive|Docs|Sheets|Slides|Forms)$/i, '')
    .replace(/\s+-\s+YouTube$/i, '')
    .trim().slice(0, 120) || null;
}

export async function revisar(url: string, f: typeof fetch = fetch) {
  let u: URL;
  try { u = new URL(url); } catch { return { ok: false, problema: 'no_abre', titulo: null, fuente: null }; }
  if (!/^https?:$/.test(u.protocol) || hostPrivado(u.hostname)) {
    return { ok: false, problema: 'no_abre', titulo: null, fuente: null };
  }
  const fuente = fuenteDe(u);
  const ctl = AbortSignal.timeout(8000);
  const headers = { 'User-Agent': 'Mozilla/5.0 (Aula; revisar enlace)', 'Accept-Language': 'es' };

  if (fuente === 'YouTube') {
    try {
      const r = await f(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: ctl, headers });
      if (r.ok) {
        const d = await r.json();
        return { ok: true, problema: null, titulo: d.title ?? null, fuente };
      }
      return { ok: false, problema: 'no_abre', titulo: null, fuente };
    } catch {
      return { ok: false, problema: 'no_abre', titulo: null, fuente };
    }
  }

  try {
    const r = await f(url, { redirect: 'follow', signal: ctl, headers });
    const final = new URL(r.url || url);
    const esGoogle = /(^|\.)google\.com$/.test(u.hostname);
    if (esGoogle && (final.hostname === 'accounts.google.com' || /ServiceLogin|signin/i.test(final.pathname))) {
      return { ok: false, problema: 'drive_privado', titulo: null, fuente };
    }
    if (esGoogle && (r.status === 401 || r.status === 403)) {
      return { ok: false, problema: 'drive_privado', titulo: null, fuente };
    }
    if (r.status >= 400) {
      return { ok: false, problema: 'no_abre', titulo: null, fuente };
    }
    const tipo = r.headers.get('content-type') || '';
    let titulo: string | null = null;
    if (tipo.includes('text/html')) {
      const texto = (await r.text()).slice(0, 200_000);
      titulo = tituloHtml(texto);
    } else {
      await r.body?.cancel();
    }
    return { ok: true, problema: null, titulo, fuente };
  } catch {
    return { ok: false, problema: 'no_abre', titulo: null, fuente };
  }
}

if (typeof Deno !== "undefined") Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Usa POST' }, 405);
  let url = '';
  try { ({ url } = await req.json()); } catch { /* vacío */ }
  if (typeof url !== 'string' || url.length > 2000) return json({ error: 'Falta url' }, 400);
  return json(await revisar(url.trim()));
});
