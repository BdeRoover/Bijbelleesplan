// Rooktest van de pagina in een echte browser tegen de emulators: npm run test:app
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, collection, getDocs, deleteDoc } from 'firebase/firestore';

const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(execSync('npm root -g').toString().trim() + '/playwright'); }

const CODE = 'testgroepscode-0123456789abcdef';
const root = new URL('../', import.meta.url), sdk = new URL('node_modules/firebase/', import.meta.url);
const server = createServer((q, r) => {
  const pad = q.url.split('?')[0];
  if (pad === '/plan-chrono.js') { r.setHeader('content-type', 'text/javascript'); return r.end(readFileSync(new URL('plan-chrono.js', root))); }
  if (pad === '/sw.js') { r.setHeader('content-type', 'text/javascript'); try { return r.end(readFileSync(new URL('sw.js', root))); } catch { r.statusCode = 404; return r.end(); } }
  if (pad === '/config.js') { r.setHeader('content-type', 'text/javascript');
    return r.end('window.FIREBASE_CONFIG={apiKey:"test",authDomain:"demo-bijbel.firebaseapp.com",projectId:"demo-bijbel",appId:"1:1:web:1"};window.FIREBASE_EMULATOR={host:"127.0.0.1",auth:9099,firestore:8080};'); }
  r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(readFileSync(new URL('index.html', root)));
}).listen(5055);
const env = await initializeTestEnvironment({ projectId: 'demo-bijbel', firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync(new URL('firestore.rules', root), 'utf8') } });
await env.clearFirestore();
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups', CODE), {}));

const browser = await playwright.chromium.launch();
const fouten = [];
async function telefoon() {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await c.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(new URL(r.request().url().split('/').pop(), sdk)) }));
  await c.route('https://fonts.googleapis.com/**', r => r.abort());
  const p = await c.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => fouten.push(e.message));
  await p.goto('http://127.0.0.1:5055/#' + CODE);
  return p;
}
const doeMee = async (p, naam) => { await p.fill('#naam', naam); await p.click('#meeknop'); await p.waitForSelector('#code:has-text("-")'); };
const stand = (p, naam) => p.locator('#groep details', { hasText: naam }).locator('strong');
const wacht = async (loc, tekst) => { for (let i = 0; i < 100; i++) { if (await loc.textContent() === tekst) return; await new Promise(r => setTimeout(r, 100)); } assert.equal(await loc.textContent(), tekst); };

try {
  const a = await telefoon(), b = await telefoon();
  await doeMee(a, 'Anna');
  await doeMee(b, '<img src=x onerror=alert(1)>');
  await a.waitForSelector('#groep details:has-text("<img")');
  assert.equal(await a.locator('#groep img').count(), 0, 'naam wordt als tekst getoond');

  await a.click('#alles');
  await a.waitForFunction(() => +document.querySelector('#groep details strong').textContent > 200);
  const totaal = await stand(a, 'Anna').textContent();
  await wacht(stand(b, 'Anna'), totaal);             // live bij de ander
  await a.click('#terug');
  await wacht(stand(b, 'Anna'), '0');

  await a.context().setOffline(true);                // offline afvinken
  await a.click('#maanden [data-m="0"]');
  await a.click('.dag[data-k="0101"]');
  await wacht(stand(a, 'Anna'), '1');
  await new Promise(r => setTimeout(r, 2000));
  assert.equal(await stand(b, 'Anna').textContent(), '0', 'offline: nog niet bij de ander');
  await a.context().setOffline(false);
  await wacht(stand(b, 'Anna'), '1');

  // Gedachte delen: live bij de ander, als tekst, aan te passen.
  await a.fill('#gedachte', 'Mooi vers\n<img src=x>');
  await a.click('#deelknop');
  await b.waitForSelector('#gedachten li:has-text("Mooi vers")');
  assert.equal(await b.locator('#gedachten img').count(), 0);
  await b.waitForSelector('#nieuw:has-text("1 nieuwe gedachte")');
  assert.equal(await a.locator('#nieuw').isVisible(), false, 'eigen bericht is niet nieuw');
  await b.click('#nieuw');
  await b.waitForSelector('#nieuw', { state: 'hidden' });
  await b.waitForSelector('#gedachten li:has-text("Nieuw")');
  await b.reload();
  await b.waitForSelector('#gedachten li:has-text("Mooi vers")');
  assert.equal(await b.locator('#nieuw').isVisible(), false, 'gezien blijft gezien');
  await b.evaluate(() => scrollTo(0, 0));
  await a.waitForSelector('#deelknop:has-text("Bijwerken")');
  await a.fill('#gedachte', 'Aangepast');
  await a.click('#deelknop');
  await b.waitForSelector('#gedachten li:has-text("Aangepast")');
  assert.equal(await b.locator('#gedachten li').count(), 1);

  // Reageren: half getypte tekst blijft staan als er iets binnenkomt.
  await b.click('.reageer');
  await b.fill('.reactievorm input', 'Half getypt');
  await a.click('.reageer');
  await a.fill('.reactievorm input', 'Van Anna <img src=x>');
  await a.click('.reactievorm button');
  await b.waitForSelector('.reacties li:has-text("Van Anna")');
  assert.equal(await b.inputValue('.reactievorm input'), 'Half getypt');
  await b.click('.reactievorm button');
  await a.waitForSelector('.reacties li:has-text("Half getypt")');
  assert.equal(await a.locator('#gedachten img').count(), 0);
  await a.evaluate(() => scrollTo(0, 0));
  await a.locator('.reacties li', { hasText: 'Van Anna' }).locator('button').click();
  await b.waitForFunction(() => !document.querySelector('#gedachten').textContent.includes('Van Anna'));

  // Aparte pagina met alle berichten.
  await env.withSecurityRulesDisabled(async c => {
    const lezer = (await getDocs(collection(c.firestore(), 'groups', CODE, 'readers'))).docs[0].id;
    for (const day of ['0101', '0102', '0103', '0104']) await setDoc(doc(c.firestore(), 'groups', CODE, 'thoughts', `${lezer}_y2026_${day}`), { reader: lezer, year: 'y2026', day, text: 'Ouder ' + day, at: new Date(2026, 0, +day.slice(2)) });
  });
  const aantal = () => a.locator('#gedachten > li').count();
  await a.waitForSelector('#allesberichten:not([hidden])');
  assert.equal(await aantal(), 3, 'startpagina toont de laatste drie');
  await a.click('#allesberichten');
  assert.match(a.url(), /\?berichten#/);
  await a.waitForFunction(() => document.querySelectorAll('#gedachten > li').length === 5);
  assert.equal(await a.locator('#plan').isVisible(), false);
  await a.reload();
  await a.waitForFunction(() => document.querySelectorAll('#gedachten > li').length === 5);
  await a.click('#terugknop');
  await a.waitForSelector('#plan');
  await a.click('#allesberichten');
  await a.goBack();
  await a.waitForSelector('#plan');
  assert.equal(await aantal(), 3);
  await env.withSecurityRulesDisabled(async c => {
    for (const d of (await getDocs(collection(c.firestore(), 'groups', CODE, 'thoughts'))).docs) if (d.data().text.startsWith('Ouder')) await deleteDoc(d.ref);
  });

  // Delen en herstelcode staan in het menu Instellingen.
  await a.click('#instel');
  if (await a.locator('#instellingen').isHidden()) await a.click('#instel');
  assert.equal(await a.locator('#kopieer').isVisible(), true, 'knoppen staan in het menu');
  if (await a.locator('#codevak').isHidden()) await a.click('#mijncode');
  const code = await a.locator('#code').textContent();

  // Offline openen: server weg en telefoon offline, dan herladen.
  await a.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  await a.context().setOffline(true);
  server.closeAllConnections(); await new Promise(r => server.close(r));
  await a.reload();
  await a.waitForSelector('#groep details:has-text("Anna (jij)")');
  await a.click('#maanden [data-m="0"]');
  await a.click('.dag[data-k="0102"]');
  await wacht(stand(a, 'Anna'), '2');
  await a.reload();                                  // ook het offline vinkje blijft
  await wacht(stand(a, 'Anna'), '2');
  server.listen(5055);
  await a.context().setOffline(false);
  await wacht(stand(b, 'Anna'), '2');
  const nieuw = await telefoon();                    // verder op een andere telefoon
  await nieuw.click('#heb');
  await nieuw.fill('#herstel', code.toLowerCase());
  await nieuw.click('#koppel button');
  await nieuw.waitForSelector('#groep details:has-text("Anna (jij)")');
  await a.reload();
  await a.waitForSelector('#groep details:has-text("Anna (jij)")');
  if (process.env.SCHERM) { await a.evaluate(() => scrollTo(0, 0)); await a.screenshot({ path: process.env.SCHERM, fullPage: true }); }

  await a.locator('#groep details', { hasText: 'Anna' }).locator('summary').click();
  await a.click('[data-doe="wis"]'); await a.click('[data-doe="wis"]');
  await b.waitForFunction(() => !document.querySelector('#groep').textContent.includes('Anna'));
  await a.waitForSelector('#mee:not([hidden])');
  await env.withSecurityRulesDisabled(async c => assert.equal((await getDocs(collection(c.firestore(), 'groups', CODE, 'thoughts'))).size, 0, 'gedachten weg'));
  await env.withSecurityRulesDisabled(async c => assert.equal((await getDocs(collection(c.firestore(), 'groups', CODE, 'replies'))).size, 0, 'reacties weg'));

  const fout = await telefoon();
  await fout.goto('http://127.0.0.1:5055/#verkeerde-code-0123456789');
  await fout.waitForSelector('#status:has-text("werkt niet")');

  // Het chronologische plan: eigen groep, eigen naam, vinkjes per datum over twee jaren.
  const CHRONOCODE = 'chronotestcode-0123456789abcdef';
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups', CHRONOCODE), {}));
  const op = async datum => {
    const p = await telefoon();
    await p.clock.setFixedTime(datum);
    await p.goto('http://127.0.0.1:5055/?plan=chrono#' + CHRONOCODE);
    await p.reload();
    return p;
  };
  const vroeg = await op('2026-12-31T12:00:00');
  await vroeg.waitForSelector('#wat:has-text("Bijna!")');
  assert.equal(await vroeg.title(), 'Chronologisch leesplan');
  assert.equal(await vroeg.locator('#tips').isVisible(), false);
  const c = await op('2028-02-29T12:00:00');
  await doeMee(c, 'Chris');
  assert.match(await c.locator('#datum').textContent(), /dag 425 van 547/);
  await c.click('#lees');
  await wacht(stand(c, 'Chris'), '1');
  await c.click('#alles');
  await wacht(stand(c, 'Chris'), '425');
  await c.click('#terug');
  await wacht(stand(c, 'Chris'), '1');
  await c.fill('#gedachte', 'Schrikkeldag');
  await c.click('#deelknop');
  await c.waitForSelector('#gedachten li:has-text("Schrikkeldag")');
  await c.click('#allesberichten');
  assert.match(c.url(), /plan=chrono&berichten#chrono/);
  await c.reload();
  await c.waitForSelector('#gedachten li:has-text("Schrikkeldag")');

  assert.deepEqual(fouten, []);
  console.log('APP OK');
} finally {
  await browser.close(); server.close(); await env.cleanup();
}
