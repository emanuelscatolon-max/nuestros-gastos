# GASTOS EMMA y MAQUI (versión web con usuarios propios)

Sitio estático para que Emmanuel y Macarena carguen gastos e ingresos en pesos, los clasifiquen por rubro y los vean lado a lado. Cada uno entra con su mail y su contraseña. No hace falta cuenta de Claude, y el enlace es público, pero sin usuario y contraseña no se ve ningún dato.

## Qué hay en la carpeta

- `index.html`: toda la app.
- `config.js`: los dos datos de tu proyecto de Supabase (los completás en el paso 5).
- `supabase.sql`: las tablas y las reglas de seguridad.
- `vendor/`: la librería de Supabase (versión 2.49.4, licencia MIT), incluida para no depender de ningún sitio externo.
- `manifest.webmanifest` e `icono.svg`: para agregarla a la pantalla de inicio como si fuera una app.

## Puesta en marcha (unos 15 minutos, gratis)

1. **Crear el proyecto.** Entrá a supabase.com, creá una cuenta y un proyecto nuevo (plan gratuito). Anotá la contraseña de la base, aunque esta app no la usa.
2. **Crear las tablas.** En el proyecto, abrí *SQL Editor*. Pegá todo `supabase.sql`, cambiá al final los dos mails de ejemplo por los reales y tocá *Run*.
3. **Cerrar el registro (importante).** En *Authentication*, dentro de la configuración de *Email* (Sign In / Providers), desactivá *Allow new users to sign up*. Así nadie más puede crearse un usuario.
4. **Crear los dos usuarios.** En *Authentication > Users*, tocá *Add user > Create new user*. Cargá el mail y una contraseña de cada uno, con *Auto Confirm User* tildado. Los mails tienen que ser los mismos que pusiste en el paso 2.
5. **Conectar el sitio.** En *Project Settings > API* copiá la *Project URL* y la clave *anon public*. Pegalas en `config.js`. La clave anon es pública por diseño: lo que protege los datos son las reglas del paso 2 y el registro cerrado del paso 3. No uses nunca la clave *service_role*.
6. **Publicar.** La forma más simple: entrá a app.netlify.com/drop y arrastrá esta carpeta. Te da un enlace público. Si cambiás algo de la carpeta, la volvés a subir. Cloudflare Pages y GitHub Pages también sirven.
7. **En el celular.** Abrí el enlace, entrá con tu usuario y, desde el menú del navegador, elegí *Agregar a pantalla de inicio* (el nombre puede variar según el navegador).

## Cómo se guardan los datos

Una sola tabla, `docs`, con tres colecciones: `gastos`, `ingresos` y `rubros`.

- Gasto: `{fecha AAAA-MM-DD, monto, rubro, pago: "emmanuel"|"macarena", nota, creado}`
  - En el rubro "Vacaciones en Chile" se agregan `clp` (monto en pesos chilenos) y `tc: {clp, ars}` (cotizaciones por dólar usadas). `monto` sigue siendo en pesos argentinos.
- Ingreso: `{fecha, monto, quien, nota, creado}`
- Rubro agregado por ellos: `{nombre}`

El saldo es mensual: ingresos del mes menos gastos del mes. No se arrastra al mes siguiente.

Los cambios de uno aparecen en el otro al instante (y la pantalla se refresca sola cada 30 segundos por las dudas).

## Sin internet

- `sw.js` guarda la app en el dispositivo. La primera vez hay que abrirla con internet y entrar; después abre aunque no haya señal, sin volver a pedir la contraseña.
- Los datos se copian en el dispositivo (IndexedDB `gastos-local`: `docs` es la copia, `cola` los cambios sin subir). Gastos, ingresos, vencimientos, correcciones, borrados y fotos de tickets se anotan ahí y suben solos cuando hay conexión y la app está abierta.
- Cada carga tiene su id desde el principio, así que reintentar no duplica. Si los dos corrigen lo mismo, queda lo último que se subió.
- Necesitan internet: entrar por primera vez, ver tickets ya subidos, los resúmenes de tarjeta y actualizar la cotización.
- "Salir" borra la copia del dispositivo. Si hay algo sin subir, avisa antes.
- Si se cambia un archivo de `vendor/`, subir el número de `APP` en `sw.js`.

## Límites a tener en cuenta

- Los gastos que ya cargaste en la versión de Claude no se pasan solos a esta. Si hay datos, se pueden migrar.
- Cualquiera de los dos usuarios puede ver, corregir y borrar todo. Es lo esperado para una cuenta compartida de pareja.
- El plan gratuito de Supabase suele pausar el proyecto si pasa una semana sin que nadie lo use. Se reactiva desde el panel con un botón y no pierde datos.
- Probé la lógica con una base simulada. La conexión real con tu proyecto de Supabase se prueba recién cuando completes `config.js`.
