// Confere se o navegador aceita instalar o app e se o botão Instalar app funciona. Uso: node tests/pwa.cjs [captura.png]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const site = path.join(__dirname, '../site');
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => { const p = path.join(site, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
  if (!fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[p.split('.').pop()] }).end(fs.readFileSync(p)); });
(async () => {
  await new Promise((ok) => srv.listen(0, ok));
  const b = await chromium.launch(); const { defaultBrowserType, ...px } = devices['Pixel 7'];
  // O contexto normal do Playwright é anônimo, e aba anônima nunca pode instalar: esse erro é ignorado.
  const p = await (await b.newContext({ ...px, locale: 'pt-BR' })).newPage();
  await p.goto(`http://localhost:${srv.address().port}/`); await p.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await p.context().newCDPSession(p);
  const man = await cdp.send('Page.getAppManifest'); assert.deepEqual(man.errors, []); assert.ok(man.data.includes('Meus Gastos'));
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors.filter((e) => e.errorId !== 'in-incognito'), []);
  assert.equal(await p.locator('.instalar').count(), 0);
  await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.pediu = true; }; dispatchEvent(e); });
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.getByText('Instalar app').click(); assert.equal(await p.evaluate(() => window.pediu), true); assert.equal(await p.locator('.convite').count(), 0);
  console.log('pwa ok, avisos do navegador:', JSON.stringify(installabilityErrors)); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
