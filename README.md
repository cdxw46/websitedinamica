# Foro Coches Postgres

Web dinamica de un foro para hablar de coches, hecha con Node.js, Express y PostgreSQL.

## Archivos importantes en la raiz

- `package.json`: dependencias y scripts de Railway/Node.
- `server.js`: entrada principal que arranca la web.
- `.env.example`: ejemplo de variables de entorno.
- `schema.sql`: migracion SQL de PostgreSQL.
- `README.md`: instrucciones de despliegue y pruebas.

## Funcionalidades

- Crear temas con titulo, modelo, categoria, autor y mensaje.
- Listar debates con busqueda y filtro por categoria.
- Ver detalle de un tema con contador de vistas.
- Votar temas.
- Publicar respuestas.
- Persistencia real en PostgreSQL.
- Tests end-to-end con Playwright.

## Variables de entorno

Copia `.env.example` a `.env` para desarrollo local:

```bash
cp .env.example .env
```

La variable obligatoria es:

```text
DATABASE_URL=postgres://usuario:password@host:puerto/base
```

## Railway + Postgres

Si la web y Postgres estan dentro del mismo proyecto de Railway:

1. En el servicio web crea una variable llamada `DATABASE_URL`.
2. Como valor pon exactamente:

```text
${{ Postgres.DATABASE_URL }}
```

3. Guarda los cambios y redeploya el servicio.

No hace falta pegar a mano la URL publica de Postgres dentro de Railway; la referencia `${{ Postgres.DATABASE_URL }}` conecta el servicio con la base correcta.

## Ejecutar en local

Instala dependencias:

```bash
npm install
```

Aplica migraciones:

```bash
npm run db:migrate
```

Arranca la web:

```bash
npm start
```

Abre `http://localhost:3000`.

## Tests end-to-end

Los tests esperan una base disponible en `DATABASE_URL`. Si no defines una variable, usan:

```text
postgres://postgres:postgres@127.0.0.1:5432/foro_coches_test
```

Ejecuta:

```bash
npm test
```

Los tests cubren crear un tema, votar, responder y buscar en el foro.
