# Aula

Aula virtual gratuita y liviana para profes particulares y academias pequeñas.
El material se comparte como enlaces (YouTube, Drive, cualquier página), así casi no se gasta almacenamiento.

- **Profe:** cuenta con correo y clave. Crea clases (con color), comparte el código por WhatsApp, acepta alumnos,
  publica Material o Tareas pegando un enlace (la app comprueba que abre y avisa si el Drive es privado),
  ve quién entregó y recuerda por WhatsApp a los que faltan.
- **Alumno:** entra con código de clase y nombre, sin correo ni contraseña. Ve sus tareas, entrega con foto
  (se comprime a baja calidad, ~40–200 KB) o con enlace, y comenta dudas en el hilo de cada tarea.
- **Sin internet:** se ve la última lista guardada; la entrega se guarda y se envía sola al volver la conexión.
- **Privacidad (menores):** sin correo de alumnos; un alumno no ve las entregas ni la lista de sus compañeros;
  las fotos están en un bucket privado que solo ve el profe de esa clase; los comentarios son un hilo público
  de la clase (no hay mensajes privados entre alumnos).

## Cómo está hecho

- Frontend: Preact + Vite, una sola página que se instala como app (PWA). Se publica gratis en GitHub Pages.
- Backend: [Supabase](https://supabase.com) plan gratis: Postgres con seguridad por filas (RLS), inicio de sesión
  (profes con correo, alumnos anónimos), Storage para fotos y una función (`revisar-enlace`) que comprueba enlaces.
- Todo el esquema y los permisos están en `supabase/migrations/`.

## Poner en marcha (una vez)

### 1. Supabase
1. Crea una cuenta en supabase.com y un proyecto nuevo (región São Paulo si tus alumnos están en Sudamérica).
2. **SQL Editor › New query**: pega todo el archivo `supabase/migrations/20261221000000_aula.sql` y toca **Run**.
3. **Authentication › Sign In / Providers**:
   - activa **Allow anonymous sign-ins**;
   - en **Email**, desactiva **Confirm email** (el correo gratis de Supabase solo manda 2 por hora).
4. **Authentication › Rate limits**: sube *anonymous sign-ins* a 100 por hora (una clase entera entra desde el mismo wifi).
5. **Edge Functions › Deploy a new function › Via Editor**: nómbrala `revisar-enlace` y pega
   `supabase/functions/revisar-enlace/index.ts`.
6. **Project Settings › API Keys**: copia la **Publishable key**; y en **Data API** la **Project URL**.
7. **Authentication › URL Configuration**: pon la dirección de la app en **Site URL** (paso 2).

### 2. Publicar
1. En el repositorio de GitHub: **Settings › Secrets and variables › Actions › Variables**, crea
   `VITE_SUPABASE_URL` y `VITE_SUPABASE_KEY` con los dos valores de arriba.
2. **Settings › Pages › Source: GitHub Actions**.
3. Cada push a `main` publica la app en `https://<usuario>.github.io/<repo>/`.

## Desarrollo local

```bash
npm install
npx supabase start          # Supabase local (necesita Docker)
cp .env.example .env        # pon la URL y la clave publicable que muestra el comando anterior
npm run dev
npm test                    # pruebas de seguridad y de la función de enlaces
node tests/e2e.mjs          # recorrido completo en el navegador
```

## Límites del plan gratis (para tenerlos a la vista)

- Base de datos 500 MB, fotos 1 GB (≈ 7.000–20.000 entregas con foto), 5 GB de descarga al mes, 50.000 usuarios al mes.
- El proyecto se pausa tras 7 días sin uso: la tarea `Mantener Supabase despierto` lo evita.
- Si algún día se llena, el plan Pro cuesta 25 USD/mes; antes de eso conviene borrar fotos de cursos viejos.
