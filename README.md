# Control Olivos

Aplicación estática para Vercel con Supabase Auth y almacenamiento centralizado en Supabase.

## Tablas conectadas

- `hermanos`: lectura, creación, edición y desactivación.
- `ausencias`: lectura, creación y eliminación.
- `programas`: lectura y guardado por mes/semana mediante `upsert`.
- `cuentas`: lectura, creación y eliminación.

La rotación del generador se conserva localmente porque no forma parte de las tablas actuales.

## Antes de probar

1. Abre Supabase > SQL Editor.
2. Ejecuta `supabase-setup.sql` una sola vez.
3. Confirma que tu usuario exista en Authentication.
4. Publica los cambios en GitHub/Vercel.

## Publicar cambios

```bash
git add .
git commit -m "Conectar todas las tablas a Supabase"
git push
```
