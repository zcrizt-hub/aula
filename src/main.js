import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './estilos.css';
import { sb, configurado, vaciarCola } from './lib.js';
import { html, Cargando, Toast } from './ui.js';
import { CuentaProfe, NuevaClave, InicioProfe, MiClase, NuevaClase, EditarActividad, QuienEntrego } from './profe.js';
import { Bienvenida, Entrar, Espera, MisTareas, MisClasesAlumno, Entregar, Comentarios, VerMaterial } from './alumno.js';

function useRuta() {
  const leer = () => {
    const [ruta, qs] = (location.hash.slice(1) || '/').split('?');
    return { ruta, params: new URLSearchParams(qs || '') };
  };
  const [r, setR] = useState(leer);
  useEffect(() => {
    const f = () => { sessionStorage.setItem('navego', '1'); setR(leer()); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}

function useSesion() {
  const [s, setS] = useState({ cargando: true });
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setS({ sesion: data.session }));
    const { data } = sb.auth.onAuthStateChange((evento, sesion) => {
      setS({ sesion, recuperar: evento === 'PASSWORD_RECOVERY' });
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return s;
}

function App() {
  const { ruta, params } = useRuta();
  const s = useSesion();
  if (s.cargando) return html`<${Cargando} />`;
  const user = s.sesion?.user;
  const esProfe = !!user && !user.is_anonymous;
  const esAlumno = !!user && user.is_anonymous;
  if (s.recuperar) return html`<${NuevaClave} />`;

  const p = ruta.split('/').filter(Boolean);
  const redir = (a) => { location.replace('#' + a); return null; };

  // Rutas públicas
  if (p[0] === 'entrar') return html`<${Entrar} codigo=${params.get('codigo')} esProfe=${esProfe} />`;
  if (p[0] === 'profe' && p[1] === 'cuenta') return esProfe ? redir('/profe') : html`<${CuentaProfe} />`;

  // Profe
  if (p[0] === 'profe') {
    if (!esProfe) return redir('/profe/cuenta');
    if (!p[1]) return html`<${InicioProfe} />`;
    if (p[1] === 'nueva') return html`<${NuevaClase} primera=${params.get('primera') === '1'} />`;
    if (p[1] === 'c' && p[3] === 'actividad') return html`<${EditarActividad} key=${p[2] + (p[4] || '')} claseId=${p[2]} itemId=${p[4]} />`;
    if (p[1] === 'c') return html`<${MiClase} key=${p[2]} id=${p[2]} />`;
    if (p[1] === 't') return html`<${QuienEntrego} itemId=${p[2]} />`;
  }

  // Enlace directo desde WhatsApp: #/ver/<actividad>?c=<código>
  if (p[0] === 'ver') return html`<${Ver} key=${p[1]} itemId=${p[1]} codigo=${params.get('c')} esProfe=${esProfe} esAlumno=${esAlumno} />`;

  // Comentarios (profe o alumno)
  if (p[0] === 'c' && user) return html`<${Comentarios} itemId=${p[1]} esProfe=${esProfe} />`;

  // Alumno
  if (esAlumno) {
    if (p[0] === 'espera') return html`<${Espera} claseId=${p[1]} />`;
    if (p[0] === 'entregar') return html`<${Entregar} itemId=${p[1]} />`;
    if (p[0] === 'material') return html`<${VerMaterial} itemId=${p[1]} />`;
    if (p[0] === 'alumno' && p[1] === 'tareas') return html`<${MisTareas} />`;
    if (p[0] === 'alumno') return html`<${MisClasesAlumno} />`;
    return redir('/alumno');
  }

  if (esProfe) return redir('/profe');
  if (p[0]) return redir('/');
  return html`<${Bienvenida} />`;
}

// Decide a dónde llevar a quien abre el enlace de una actividad
function Ver({ itemId, codigo, esProfe, esAlumno }) {
  useEffect(() => {
    if (!esProfe && !esAlumno) {
      sessionStorage.setItem('despues', '/ver/' + itemId);
      location.replace('#/entrar' + (codigo ? '?codigo=' + encodeURIComponent(codigo) : ''));
      return;
    }
    sb.from('items').select('id,tipo,clase_id').eq('id', itemId).maybeSingle().then(({ data }) => {
      if (esProfe) {
        location.replace(!data ? '#/profe' : data.tipo === 'tarea' ? '#/profe/t/' + data.id : `#/profe/c/${data.clase_id}/actividad/${data.id}`);
        return;
      }
      if (!data) {
        // Aún no está en esa clase (o la actividad se borró): que pida entrar
        sessionStorage.setItem('despues', '/ver/' + itemId);
        location.replace(codigo ? '#/entrar?codigo=' + encodeURIComponent(codigo) : '#/alumno');
        return;
      }
      localStorage.setItem('claseAlumno', data.clase_id);
      location.replace((data.tipo === 'tarea' ? '#/entregar/' : '#/material/') + data.id);
    });
  }, [itemId]);
  return html`<${Cargando} />`;
}

function SinConfigurar() {
  return html`<main class="centro"><h1 style="font-size:24px">Falta conectar Supabase</h1>
    <p>Copia <code>.env.example</code> como <code>.env</code> y pon la URL y la clave publicable de tu proyecto.</p></main>`;
}

render(html`${configurado ? html`<${App} />` : html`<${SinConfigurar} />`}<${Toast} />`, document.getElementById('app'));

// Funciona sin internet: guarda la app en el teléfono
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
if (configurado) addEventListener('online', () => vaciarCola());
