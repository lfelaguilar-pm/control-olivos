# Control Olivos del Norte

Proyecto web estático preparado para Vercel.

## Archivos

- `index.html`: estructura de la aplicación.
- `css/styles.css`: estilos.
- `js/supabase.js`: configuración pública de Supabase.
- `js/app.js`: autenticación, hermanos, programa, cuentas y exportaciones.

## Estado de persistencia

- **Supabase:** autenticación y tabla `hermanos` (crear, leer, editar y desactivar).
- **Temporalmente en localStorage:** ausencias, programas, rotación y cuentas.

## Prueba local

No abras el HTML con doble clic. Sirve la carpeta mediante un servidor local, por ejemplo:

```bash
python -m http.server 5500
```

Después abre `http://localhost:5500`.

## Requisitos en Supabase

1. Usuario creado y confirmado en Authentication.
2. Tabla `hermanos` con columnas `id`, `nombre`, `roles`, `activo`, `created_at`, `updated_at`.
3. RLS habilitado.
4. Políticas SELECT, INSERT, UPDATE y DELETE para el rol `authenticated`.

## Despliegue en Vercel

Sube esta carpeta a un repositorio nuevo en GitHub e impórtalo desde Vercel como proyecto estático, sin comando de build.
