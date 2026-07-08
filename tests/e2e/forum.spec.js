const { test, expect } = require('@playwright/test');
process.env.NODE_ENV = 'test';

const db = require('../../src/db');

test.beforeEach(async () => {
  await db.resetForTests();
});

test.afterAll(async () => {
  await db.close();
});

test('user can create, vote, reply and search car forum topics', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Habla de coches/i })).toBeVisible();

  await page.getByRole('link', { name: 'Abrir debate' }).click();
  await page.getByLabel('Titulo').fill('Turbo silba demasiado en mi Supra');
  await page.getByLabel('Modelo').fill('Toyota Supra MK4');
  await page.getByLabel('Categoria').selectOption('mecanica');
  await page.getByLabel('Tu nombre').fill('Diego');
  await page.getByLabel('Mensaje').fill('Desde ayer el turbo silba mucho al acelerar fuerte y quiero comparar experiencias.');
  await page.getByRole('button', { name: 'Publicar tema' }).click();

  await expect(page.getByRole('status')).toContainText('Tema creado correctamente');
  await expect(page.getByRole('heading', { name: 'Turbo silba demasiado en mi Supra' })).toBeVisible();
  await expect(page.getByText('Toyota Supra MK4')).toBeVisible();

  await page.getByRole('button', { name: /Votar tema \(0\)/ }).click();
  await expect(page.getByRole('status')).toContainText('Voto registrado');
  await expect(page.getByRole('button', { name: /Votar tema \(1\)/ })).toBeVisible();

  await page.getByLabel('Tu nombre').fill('Laura');
  await page.getByLabel('Respuesta').fill('Revisa manguitos de admision y holgura del eje antes de exigir el turbo.');
  await page.getByRole('button', { name: 'Enviar respuesta' }).click();

  await expect(page.getByRole('status')).toContainText('Respuesta publicada');
  await expect(page.getByText('Revisa manguitos de admision')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Respuestas (1)' })).toBeVisible();

  await page.getByRole('link', { name: 'Foro Coches' }).click();
  await expect(page.locator('.topic-card')).toContainText('Turbo silba demasiado en mi Supra');
  await expect(page.locator('.topic-card')).toContainText('1');

  await page.getByLabel('Buscar').fill('Supra');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page.locator('.topic-card')).toHaveCount(1);
  await expect(page.locator('.topic-card')).toContainText('Toyota Supra MK4');
});
