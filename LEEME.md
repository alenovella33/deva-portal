# Portal de Referentes DEVA

Espacio privado para que cada provincia cargue lo que hace en el año, con chat tipo WhatsApp entre referentes, y un **Diario** + **Reporte por fechas** para la coordinación.

## Qué hace

| Quién | Qué ve y qué puede hacer |
|---|---|
| **Referente provincial** | Carga actividades de **su** provincia (fecha, tipo, juego, lugar, participantes, descripción, resultados, fotos, videos y documentos). Chatea en el grupo **General**, en el grupo de **su provincia** y por **privado**. Ve el diario y el reporte de su provincia. |
| **Administrador (coordinación)** | Ve **todas** las provincias y todos los grupos. **Diario** con todo ordenado día por día. **Reporte** del período que elija (PDF o Excel). Aprueba usuarios y asigna provincias. No lee los chats privados de otras personas. |
| **Usuario nuevo** | No ve nada hasta que la coordinación lo aprueba y le asigna su provincia. |

**Chat:** texto, fotos, videos, audios grabados desde el micrófono, cualquier archivo (hasta 50 MB), pegar imágenes, arrastrar archivos, mensajes en vivo y avisos de no leídos. Con **📌 Guardar en el diario**, un mensaje pasa al diario y puede entrar en el reporte.

**Seguridad:** login con mail y contraseña. Los permisos se aplican **en la base de datos** (Row Level Security), no solo en la pantalla: aunque alguien manipule la página, no puede leer otra provincia. Los archivos están en un depósito **privado** y se abren con links que vencen en 1 hora.

---

## Probarlo ya (modo demo)

1. Clic derecho en `servidor-local.ps1` → **Ejecutar con PowerShell**.
2. Abrir http://localhost:8080
3. Entrar con cualquier usuario de prueba. Para probar el chat en vivo, abrir otra pestaña y entrar con otro usuario.

En modo demo los datos quedan solo en ese navegador. Para empezar de cero: **Mi perfil → Reiniciar datos de la demo**.

---

## Ponerlo en marcha de verdad (unos 20 minutos, sin programar)

### 1. Crear la base de datos (Supabase, gratis para empezar)
1. Crear una cuenta en https://supabase.com y un **New project** (región: São Paulo). Guardá la contraseña de la base de datos.
2. En el proyecto: **SQL Editor → New query**, pegar todo el contenido de `supabase/schema.sql` y tocar **Run**.
   Después correr, en orden, `02-documentos.sql`, `03-solicitud.sql`, `04-directivos.sql` y `05-competidores.sql` (sección Competidores).
3. **Project Settings → API**: copiar **Project URL** y la clave **anon public**.
4. Pegar los dos valores en `js/config.js`.

### 2. Publicar la web
La opción más simple es **Netlify**: en https://app.netlify.com/drop, arrastrar la carpeta `deva-portal`. Te da un link `https://algo.netlify.app` con HTTPS.
Después se puede usar un subdominio propio, por ejemplo `portal.deva.org.ar` (lo configura quien maneje el dominio de DEVA).
También sirven Vercel, GitHub Pages o el hosting actual del sitio: son archivos estáticos.

### 3. Configurar el login
En Supabase: **Authentication → URL Configuration → Site URL**: poner el link del portal (el de Netlify o el subdominio).
Así, los mails de confirmación y de "olvidé mi contraseña" llevan al portal.

### 4. Convertirte en administrador
1. Entrar al portal → **Crear cuenta** con tu mail y confirmarlo.
2. En Supabase → SQL Editor, ejecutar (con tu mail):
   ```sql
   update public.perfiles set rol = 'admin' where email = 'TU-MAIL@ejemplo.com';
   ```
3. Volver al portal y entrar.

### 5. Sumar a los referentes
Pasales el link. Cada uno crea su cuenta y aparece en **Usuarios** como *Pendiente*. Ahí le ponés **Referente** y su **provincia** → **Guardar**.

---

## Uso del día a día
- **Referentes:** "Mi provincia" → **＋ Cargar actividad** cada vez que hacen algo, con las fotos.
- **Coordinación:** el **Diario** muestra todo día por día y se puede filtrar por fechas, provincia, tipo o palabra.
- **Reporte anual:** **Reporte** → elegir *Desde/Hasta* (o el botón del año) → **Generar** → **Imprimir / Guardar PDF**, o **Descargar Excel (CSV)** para trabajar los datos.

## Costos y límites
El plan gratis de Supabase incluye 500 MB de base de datos y 1 GB de archivos, suficiente para empezar.
Si van a subir muchos videos, conviene el plan Pro (USD 25 por mes, 100 GB).
En el plan gratis, un proyecto **se pausa después de 7 días sin uso**. Se reactiva desde el panel, pero si el portal se usa poco, tenelo en cuenta.

## Recomendaciones de seguridad
- En Supabase → Authentication → Providers → Email: dejar **Confirm email** activado.
- Activar **Leaked password protection** si está disponible en tu plan.
- No compartir nunca la clave `service_role`: el portal usa solo la `anon`, que es pública por diseño.
- Cuando un referente deja el cargo: en **Usuarios**, pasarlo a *Pendiente* y el acceso se corta en el momento.

## Archivos
```
index.html            página del portal
css/styles.css        diseño (computadora, celular e impresión del reporte)
js/config.js          ← acá van los datos de Supabase
js/api.js             conexión a datos (Supabase o demo)
js/app.js             pantallas: actividades, chat, diario, reporte, usuarios
supabase/schema.sql   tablas, permisos por provincia, archivos privados, chat en vivo
servidor-local.ps1    servidor para probar en tu PC
```
