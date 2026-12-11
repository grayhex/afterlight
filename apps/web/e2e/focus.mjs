// Use scripts/browser-test.sh. Only synthetic accounts, isolated real PostgreSQL, API, SMTP and browser sessions.
import { chromium } from 'playwright-core';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const { COMPOSE_PROJECT_NAME, BETA_DATABASE, BETA_PORT, BETA_INBOX_PORT, CHROMIUM_PATH, SCREENSHOTS } =
  process.env;
assert.match(COMPOSE_PROJECT_NAME ?? '', /^afterlight-browser-[a-z0-9-]+$/);
assert.equal(BETA_DATABASE, 'afterlight_browser_test');
const base = 'http://localhost:' + Number(BETA_PORT);
const inbox = 'http://127.0.0.1:' + Number(BETA_INBOX_PORT);
const id = randomBytes(4).toString('hex');
const password = randomBytes(20).toString('hex');
const phrase = randomBytes(20).toString('hex');
const message = 'Тестовая открытка · ' + id + '\nПроверка переноса и кириллицы 🌙';
const address = (role) => role + '-' + id + '@example.com';
const browser = await chromium.launch({ executablePath: CHROMIUM_PATH, headless: true });
const errors = [];
const pages = [];
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const click = (p, name) => btn(p, name).click();
const visible = (p, text) => p.getByText(text, { exact: false }).first().waitFor();
const goto = (page, path) => page.goto(base + path, { waitUntil: 'networkidle' });
async function shot(p, name) {
  if (!SCREENSHOTS) return;
  await mkdir(SCREENSHOTS, { recursive: true });
  await p.screenshot({ path: SCREENSHOTS + '/' + name + '.png', fullPage: true });
}
async function pageFor() {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(12000);
  page.on('dialog', (d) => d.accept());
  page.on('pageerror', (e) => errors.push(e.name));
  page.on('request', (req) => {
    if (
      req.url().startsWith(base + '/api/') &&
      (req.postData()?.includes(id + '\\n') || req.postData()?.includes(phrase))
    )
      errors.push('secret in request');
  });
  page.on('response', (res) => {
    if (res.status() >= 500) errors.push(String(res.status()) + ' ' + new URL(res.url()).pathname);
  });
  return page;
}

async function mail(email, path) {
  for (let n = 0; n < 60; n++) {
    const { messages } = await (await fetch(inbox + '/api/v1/messages?limit=100')).json();
    for (const m of messages.filter((m) => m.To.some((t) => t.Address === email))) {
      const { Text } = await (await fetch(inbox + '/api/v1/message/' + m.ID)).json();
      const link = Text.split(/\s+/).find((t) => t.startsWith(base + path));
      if (link) return link;
    }
    await delay(500);
  }
  throw new Error('Missing test mail for ' + path);
}

async function login(p, email, pass = password) {
  await goto(p, '/');
  await p.locator('input[name=email]').fill(email);
  await p.locator('input[name=password]').fill(pass);
  await click(p, 'Войти');
  await visible(p, 'Ваше цифровое наследие');
}
async function register(role, name) {
  const p = await pageFor();
  const email = address(role);
  await goto(p, '/register');
  await p.locator('[name=name]').fill(name);
  await p.locator('[name=email]').fill(email);
  await p.locator('[name=password]').fill(password);
  await p.getByRole('checkbox').check();
  await click(p, 'Зарегистрироваться');
  await visible(p, 'Проверьте почту');
  await p.goto(await mail(email, '/verify-email#'));
  await visible(p, 'Адрес подтверждён');
  assert(!p.url().includes('#'));
  await login(p, email);
  return p;
}

async function vote(p, choice) {
  await goto(p, '/cabinet/verification');
  await click(p, choice);
  await click(p, 'Да, ' + choice.toLowerCase());
  await visible(p, 'Решение принято');
}

async function run() {
  const owner = await register('owner', 'Алексей С.');
  const recipient = await register('reader', 'Анна');
  const other = await register('other', 'Михаил');
  console.log('ok · verified accounts, login');
  await click(owner, 'Создать сейф');
  await owner.locator('[name=name]').fill('Личные документы');
  await owner.locator('textarea').fill('Документы, инструкции и важные сведения');
  await click(owner, 'Создать и настроить');
  const editor = owner.getByRole('dialog');
  await click(editor, 'Создать код сейфа');
  const code = await editor.getByTestId('recovery').innerText();
  await editor.locator('[type=password]').fill(code);
  await click(editor, 'Подтвердить код');
  await editor.locator('textarea').fill(message);
  const post = owner.waitForRequest((r) => r.url().endsWith('/api/blocks') && r.method() === 'POST');
  await click(editor, 'Зашифровать и сохранить');
  const body = (await post).postDataJSON();
  assert(body.ciphertext.startsWith('v1.') && !JSON.stringify(body).includes(code));
  await click(editor, 'Прочитать');
  assert.equal((await editor.locator('pre').textContent()) === message, true);
  await editor.getByLabel('Адрес получателя').fill(address('reader'));
  await click(editor, 'Добавить получателя');
  await visible(editor, 'Ожидает ключ');
  await mail(address('reader'), '/my-key');
  console.log('ok · browser encryption, sealed vault and recipient notice');

  await goto(recipient, '/my-key');
  for (const field of await recipient.locator('#new + p + form input').all()) await field.fill(phrase);
  await click(recipient, 'Создать ключ');
  const downloading = recipient.waitForEvent('download');
  await click(recipient, 'Скачать резервный файл');
  const file = await (await downloading).path();
  await recipient.locator('input[type=file]').setInputFiles(file);
  await recipient.locator('input[type=password]').fill(phrase);
  await click(recipient, 'Проверить файл');
  await click(recipient, 'Заявить ключ');
  await visible(recipient, 'Ключ заявлен в сейфах: 1');
  const fingerprint = await recipient.getByTestId('fingerprint').innerText();
  await click(editor, 'Обновить');
  await editor.getByLabel('Отпечаток от получателя').fill('0'.repeat(64));
  await click(editor, 'Сверить и подготовить доступ');
  await visible(editor, 'Отпечатки не совпадают');
  await editor.getByLabel('Отпечаток от получателя').fill(fingerprint);
  await click(editor, 'Сверить и подготовить доступ');
  await visible(editor, 'Доступ подготовлен');
  console.log('ok · verified key backup, out-of-band fingerprint and wrapping');

  const voters = [];
  for (let i = 0; i < 3; i++) {
    const p = await pageFor();
    const email = address('verifier' + i);
    await editor.getByLabel('Электронная почта верификатора').fill(email);
    await click(editor, 'Пригласить');
    await visible(editor, email);
    const link = await mail(email, '/invite#');
    await p.goto(link);
    await p.getByPlaceholder('Имя').fill(['Елена', 'Андрей', 'София'][i]);
    await p.locator('input[type=password]').fill(password);
    await click(p, 'Создать аккаунт и принять приглашение');
    await visible(p, 'Приглашение принято');
    if (!i) {
      await p.goto(link);
      await p.reload();
      await visible(p, 'Приглашение недействительно');
    }
    voters.push(p);
  }
  await click(editor, 'Обновить');
  await visible(editor, 'Верификаторы · 3 из 3');
  await click(editor, 'Начать проверку');
  await visible(editor, 'Ожидает голосов');
  await vote(voters[0], 'Подтвердить');
  await vote(voters[1], 'Отклонить');
  await visible(voters[1], 'Закрытие спора');
  await click(editor, 'Обновить');
  await visible(editor, 'Закрытие спора');
  await click(editor, 'Я жив · отменить передачу');
  await visible(editor, 'Отменено');
  console.log('ok · invitations, independent votes, dispute, owner cancellation');

  await click(editor, 'Начать проверку');
  await visible(editor, 'Ожидает голосов');
  await click(editor, 'Закрыть');
  await shot(owner, 'dark');
  await click(owner, 'Светлая тема');
  await shot(owner, 'light');
  await owner.setViewportSize({ width: 390, height: 844 });
  await shot(owner, 'mobile');
  assert(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await click(owner, 'Меню');
  await click(owner, 'Закрыть меню');
  await owner.context().close();
  await vote(voters[0], 'Подтвердить');
  await vote(voters[2], 'Подтвердить');
  await visible(voters[2], 'Передача не раньше');
  await goto(recipient, '/received');
  await visible(recipient, 'Пока ничего не передано');
  const delivery = base + '/api/recipients/me/deliveries/' + body.id;
  assert.equal((await recipient.request.get(delivery)).status(), 404);

  // Only a test container, no HTTP time controls or changes to production deadlines.
  execFileSync('docker', ['compose', 'exec', '-T', '-e', 'NODE_ENV=test', 'api', 'node', '--input-type=module'], {
    input: `
      import { readFileSync } from 'node:fs';
      import { randomBytes } from 'node:crypto';
      if (process.env.POSTGRES_DB !== 'afterlight_browser_test') throw new Error('wrong DB');
      process.env.DATABASE_URL='postgresql://afterlight:'+readFileSync('/credentials/db','utf8')+'@db:5432/afterlight_browser_test';
      process.env.JWT_SECRET=randomBytes(32).toString('hex');
      const { NestFactory } = await import('@nestjs/core');
      const { AppModule } = await import('./dist/src/app.module.js');
      const { OrchestratorService } = await import('./dist/src/orchestrator/orchestrator.service.js');
      const app = await NestFactory.createApplicationContext(AppModule,{logger:false});
      try {
        const result=await app.get(OrchestratorService).processTimers(new Date(Date.now()+86400000));
        if (result.finalized!==1) throw new Error('expected one release');
      } finally {await app.close()}
    `,
    stdio: ['pipe', 'ignore', 'inherit'],
  });
  assert.equal((await other.request.get(delivery)).status(), 404);
  assert.equal((await voters[0].request.get(delivery)).status(), 404);
  await mail(address('reader'), '/received');
  await click(recipient, 'Обновить список');
  await click(recipient, 'Открыть');
  await recipient.locator('input[type=file]').setInputFiles(file);
  await recipient.locator('input[type=password]').fill(phrase);
  await click(recipient, 'Расшифровать');
  assert.equal((await recipient.getByTestId('plaintext').textContent()) === message, true);
  console.log('ok · full grace boundary (test clock), offline owner, exact decryption, access checks');

  const recover = await pageFor();
  await goto(recover, '/');
  await click(recover, 'Забыли пароль?');
  await recover.locator('[name=email]').fill(address('other'));
  await click(recover, 'Отправить ссылку');
  await recover.goto(await mail(address('other'), '/reset-password#'));
  const fresh = randomBytes(20).toString('hex');
  for (const field of await recover.locator('input[type=password]').all()) await field.fill(fresh);
  await click(recover, 'Сохранить пароль');
  await visible(recover, 'Пароль изменён');
  assert.equal((await other.request.get(base + '/api/auth/me')).status(), 401);
  await login(recover, address('other'), fresh);
  assert.deepEqual(errors, []);
  console.log('ok · password recovery, session revocation, no browser errors');
}

try {
  await run();
} catch (e) {
  for (const p of pages)
    if (!p.isClosed()) console.error(new URL(p.url()).pathname, await p.locator('[role=alert]').count(), 'alerts');
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
