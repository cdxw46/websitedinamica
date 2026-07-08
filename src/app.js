const express = require('express');
const db = require('./db');

const categories = [
  { id: 'mecanica', label: 'Mecanica' },
  { id: 'electricos', label: 'Electricos' },
  { id: 'clasicos', label: 'Clasicos' },
  { id: 'rutas', label: 'Rutas' },
  { id: 'mercado', label: 'Mercado' },
];

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(value) {
  return new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function categoryLabel(categoryId) {
  return categories.find((category) => category.id === categoryId)?.label || categoryId;
}

function layout({ title, body, flash = '' }) {
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)} | Foro Coches</title>
    <link rel="stylesheet" href="/styles.css">
  </head>
  <body>
    <header class="site-header">
      <a class="brand" href="/">Foro Coches</a>
      <nav>
        <a href="/topics/new">Nuevo tema</a>
        <a href="/health">Estado</a>
      </nav>
    </header>
    <main class="shell">
      ${flash ? `<p class="flash" role="status">${escapeHtml(flash)}</p>` : ''}
      ${body}
    </main>
  </body>
</html>`;
}

function topicCard(topic) {
  return `<article class="topic-card">
    <div>
      <p class="eyebrow">${escapeHtml(categoryLabel(topic.category))} · ${escapeHtml(topic.model)}</p>
      <h2><a href="/topics/${topic.id}">${escapeHtml(topic.title)}</a></h2>
      <p>${escapeHtml(topic.content)}</p>
      <p class="meta">Por ${escapeHtml(topic.author)} · ${formatDate(topic.created_at)}</p>
    </div>
    <dl class="stats">
      <div><dt>Respuestas</dt><dd>${topic.reply_count}</dd></div>
      <div><dt>Votos</dt><dd>${topic.votes}</dd></div>
      <div><dt>Vistas</dt><dd>${topic.views}</dd></div>
    </dl>
  </article>`;
}

function validationError(message, details = {}) {
  const error = new Error(message);
  error.status = 400;
  error.details = details;
  return error;
}

function requiredText(fields, field, label, minLength) {
  const value = String(fields[field] || '').trim();
  if (value.length < minLength) {
    throw validationError(`${label} debe tener al menos ${minLength} caracteres.`);
  }
  return value;
}

async function listTopics({ q = '', category = '' }) {
  const params = [];
  const filters = [];

  if (q.trim()) {
    params.push(`%${q.trim()}%`);
    filters.push(`(topics.title ILIKE $${params.length} OR topics.model ILIKE $${params.length} OR topics.content ILIKE $${params.length})`);
  }

  if (category && categories.some((item) => item.id === category)) {
    params.push(category);
    filters.push(`topics.category = $${params.length}`);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const result = await db.query(
    `SELECT topics.*, COUNT(replies.id)::int AS reply_count
       FROM topics
       LEFT JOIN replies ON replies.topic_id = topics.id
       ${where}
      GROUP BY topics.id
      ORDER BY topics.created_at DESC`,
    params,
  );

  return result.rows;
}

function createApp() {
  const app = express();

  app.use(express.urlencoded({ extended: false }));
  app.use(express.static('public'));

  app.get('/health', async (_req, res, next) => {
    try {
      await db.query('SELECT 1');
      res.json({ ok: true, database: 'connected' });
    } catch (error) {
      next(error);
    }
  });

  app.get('/', async (req, res, next) => {
    try {
      const q = String(req.query.q || '');
      const category = String(req.query.category || '');
      const topics = await listTopics({ q, category });
      const body = `
        <section class="hero">
          <div>
            <p class="eyebrow">Comunidad en tiempo real</p>
            <h1>Habla de coches, averias, rutas y joyas clasicas</h1>
            <p>Publica una duda, vota temas interesantes y responde con tu experiencia. Todo se guarda en PostgreSQL.</p>
          </div>
          <a class="button" href="/topics/new">Abrir debate</a>
        </section>

        <section class="panel">
          <form class="filters" method="get" action="/">
            <label>
              Buscar
              <input name="q" value="${escapeHtml(q)}" placeholder="turbo, Tesla, embrague...">
            </label>
            <label>
              Categoria
              <select name="category">
                <option value="">Todas</option>
                ${categories.map((item) => `<option value="${item.id}" ${item.id === category ? 'selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
              </select>
            </label>
            <button type="submit">Filtrar</button>
          </form>
        </section>

        <section class="topic-list" aria-label="Temas del foro">
          ${topics.length ? topics.map(topicCard).join('') : '<p class="empty">Todavia no hay temas con esos filtros.</p>'}
        </section>`;

      res.send(layout({ title: 'Inicio', body, flash: req.query.created ? 'Tema creado correctamente.' : '' }));
    } catch (error) {
      next(error);
    }
  });

  app.get('/topics/new', (_req, res) => {
    const body = `
      <section class="panel narrow">
        <p class="eyebrow">Nuevo debate</p>
        <h1>Comparte algo sobre coches</h1>
        <form class="stack" method="post" action="/topics">
          <label>Titulo<input name="title" required minlength="3" placeholder="Ruido al acelerar en mi Golf GTI"></label>
          <label>Modelo<input name="model" required minlength="2" placeholder="Volkswagen Golf GTI Mk7"></label>
          <label>Categoria
            <select name="category" required>
              ${categories.map((item) => `<option value="${item.id}">${escapeHtml(item.label)}</option>`).join('')}
            </select>
          </label>
          <label>Tu nombre<input name="author" required minlength="2" placeholder="Alex"></label>
          <label>Mensaje<textarea name="content" required minlength="10" rows="7" placeholder="Cuenta el problema, modificacion o ruta que quieres debatir..."></textarea></label>
          <button type="submit">Publicar tema</button>
        </form>
      </section>`;

    res.send(layout({ title: 'Nuevo tema', body }));
  });

  app.post('/topics', async (req, res, next) => {
    try {
      const title = requiredText(req.body, 'title', 'El titulo', 3);
      const model = requiredText(req.body, 'model', 'El modelo', 2);
      const author = requiredText(req.body, 'author', 'El nombre', 2);
      const content = requiredText(req.body, 'content', 'El mensaje', 10);
      const category = String(req.body.category || '');

      if (!categories.some((item) => item.id === category)) {
        throw validationError('La categoria no es valida.');
      }

      const result = await db.query(
        `INSERT INTO topics (title, model, category, content, author)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [title, model, category, content, author],
      );

      res.redirect(`/topics/${result.rows[0].id}?created=1`);
    } catch (error) {
      next(error);
    }
  });

  app.get('/topics/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        throw validationError('Tema no valido.');
      }

      await db.query('UPDATE topics SET views = views + 1 WHERE id = $1', [id]);
      const topicResult = await db.query('SELECT * FROM topics WHERE id = $1', [id]);
      const topic = topicResult.rows[0];

      if (!topic) {
        res.status(404).send(layout({ title: 'No encontrado', body: '<section class="panel"><h1>Tema no encontrado</h1><p>Ese debate ya no existe.</p></section>' }));
        return;
      }

      const replies = await db.query('SELECT * FROM replies WHERE topic_id = $1 ORDER BY created_at ASC', [id]);
      const body = `
        <article class="panel topic-detail">
          <p class="eyebrow">${escapeHtml(categoryLabel(topic.category))} · ${escapeHtml(topic.model)}</p>
          <h1>${escapeHtml(topic.title)}</h1>
          <p>${escapeHtml(topic.content)}</p>
          <p class="meta">Por ${escapeHtml(topic.author)} · ${formatDate(topic.created_at)} · ${topic.views} vistas</p>
          <form method="post" action="/topics/${topic.id}/vote">
            <button class="secondary" type="submit">Votar tema (${topic.votes})</button>
          </form>
        </article>

        <section class="panel">
          <h2>Respuestas (${replies.rows.length})</h2>
          <div class="replies">
            ${replies.rows.length ? replies.rows.map((reply) => `
              <article class="reply">
                <p>${escapeHtml(reply.content)}</p>
                <p class="meta">Por ${escapeHtml(reply.author)} · ${formatDate(reply.created_at)}</p>
              </article>`).join('') : '<p class="empty">Se el primero en responder.</p>'}
          </div>
        </section>

        <section class="panel narrow">
          <h2>Responder</h2>
          <form class="stack" method="post" action="/topics/${topic.id}/replies">
            <label>Tu nombre<input name="author" required minlength="2" placeholder="Marta"></label>
            <label>Respuesta<textarea name="content" required minlength="3" rows="4" placeholder="Mi experiencia con ese modelo es..."></textarea></label>
            <button type="submit">Enviar respuesta</button>
          </form>
        </section>`;

      res.send(layout({ title: topic.title, body, flash: req.query.created ? 'Tema creado correctamente.' : req.query.replied ? 'Respuesta publicada.' : req.query.voted ? 'Voto registrado.' : '' }));
    } catch (error) {
      next(error);
    }
  });

  app.post('/topics/:id/vote', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      await db.query('UPDATE topics SET votes = votes + 1 WHERE id = $1', [id]);
      res.redirect(`/topics/${id}?voted=1`);
    } catch (error) {
      next(error);
    }
  });

  app.post('/topics/:id/replies', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const author = requiredText(req.body, 'author', 'El nombre', 2);
      const content = requiredText(req.body, 'content', 'La respuesta', 3);

      await db.query(
        `INSERT INTO replies (topic_id, author, content)
         VALUES ($1, $2, $3)`,
        [id, author, content],
      );
      res.redirect(`/topics/${id}?replied=1`);
    } catch (error) {
      next(error);
    }
  });

  app.use((error, _req, res, _next) => {
    const status = error.status || 500;
    const message = status >= 500 ? 'Algo ha fallado en el servidor.' : error.message;
    res.status(status).send(layout({
      title: 'Error',
      body: `<section class="panel"><h1>Error</h1><p>${escapeHtml(message)}</p><p><a href="/">Volver al foro</a></p></section>`,
    }));
  });

  return app;
}

module.exports = {
  categories,
  createApp,
};
