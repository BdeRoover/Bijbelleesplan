import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as nee } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, FieldPath, serverTimestamp } from 'firebase/firestore';

const CODE = 'testgroepscode-0123456789abcdef';
const KEY_A = 'AAAAABBBBBCCCCCDDDDD', KEY_B = 'EEEEEFFFFFGGGGGHHHHH', KEY_C = 'JJJJJKKKKKMMMMMNNNNN';
let env;
const als = uid => env.authenticatedContext(uid).firestore();
const d = (db, ...p) => doc(db, 'groups', CODE, ...p);

function meedoen(db, uid, id, key, name = 'Anna', extra = {}) {
  const b = writeBatch(db);
  b.set(d(db, 'readers', id), { name, years: {}, ...extra });
  b.set(d(db, 'secrets', key), { reader: id });
  b.set(d(db, 'devices', uid), { reader: id, key });
  return b.commit();
}
function weg(db, uid, id, key) {
  const b = writeBatch(db);
  b.delete(d(db, 'readers', id));
  b.delete(d(db, 'secrets', key));
  b.delete(d(db, 'devices', uid));
  return b.commit();
}
const vink = (db, id, jaar, dag, v) => updateDoc(d(db, 'readers', id), new FieldPath('years', jaar, dag), v);

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-bijbel', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups', CODE), {}));
});

test('toegang alleen met bestaande, lange groepscode en aanmelding', async () => {
  await ok(getDocs(collection(als('u1'), 'groups', CODE, 'readers')));
  await nee(getDocs(collection(env.unauthenticatedContext().firestore(), 'groups', CODE, 'readers')));
  await nee(getDocs(collection(als('u1'), 'groups', 'verkeerde-code-0123456789', 'readers')));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'groups', 'kort'), {}));
  await nee(getDocs(collection(als('u1'), 'groups', 'kort', 'readers')));
  await nee(getDocs(collection(als('u1'), 'groups')));
  await nee(getDoc(doc(als('u1'), 'groups', CODE)));
  await nee(setDoc(doc(als('u1'), 'groups', 'nieuwe-groep-0123456789'), {}));
  await nee(meedoen(als('u1'), 'u1', 'r1', KEY_A).then(() => setDoc(d(als('u1'), 'extra', 'x'), { a: 1 })));
});

test('meedoen, afvinken, naam wijzigen en jezelf verwijderen', async () => {
  const a = als('u1');
  await ok(meedoen(a, 'u1', 'r1', KEY_A));
  await ok(vink(a, 'r1', 'y2026', '0101', 1));
  await ok(vink(a, 'r1', 'y2026', '0101', 0));
  await ok(vink(a, 'r1', 'y2027', '1226', 1));
  await ok(updateDoc(d(a, 'readers', 'r1'), { name: 'x'.repeat(30) }));
  await ok(weg(a, 'u1', 'r1', KEY_A));
});

test('ongeldige velden, types en namen worden geweigerd', async () => {
  const a = als('u1');
  for (const name of ['', '   ', 'x'.repeat(31), 5]) await nee(meedoen(a, 'u1', 'r1', KEY_A, name));
  await nee(meedoen(a, 'u1', 'r1', KEY_A, 'Anna', { baas: true }));
  await nee(meedoen(a, 'u1', 'r1', 'KORT'));
  await nee(meedoen(a, 'u1', 'r1', KEY_A, 'Anna', { years: { y2026: { '0101': 1 } , troep: {} } }));
  await ok(meedoen(a, 'u1', 'r1', KEY_A));
  await nee(vink(a, 'r1', 'y2026', '0101', 2));
  await nee(vink(a, 'r1', 'y2026', '0101', 'ja'));
  await nee(vink(a, 'r1', 'y2026', '9999', 1));
  await nee(vink(a, 'r1', 'y1999', '0101', 1));
  await nee(updateDoc(d(a, 'readers', 'r1'), { extra: 1 }));
  await nee(updateDoc(d(a, 'readers', 'r1'), { years: 'x' }));
  await nee(updateDoc(d(a, 'readers', 'r1'), { 'years.y2026': 1 }));
});

test('een ander mag je niet wijzigen of verwijderen', async () => {
  await ok(meedoen(als('u1'), 'u1', 'r1', KEY_A));
  const b = als('u2');
  await ok(meedoen(b, 'u2', 'r2', KEY_B, 'Bram'));
  await nee(vink(b, 'r1', 'y2026', '0101', 1));
  await nee(updateDoc(d(b, 'readers', 'r1'), { name: 'Gek' }));
  await nee(deleteDoc(d(b, 'readers', 'r1')));
  await nee(weg(b, 'u2', 'r1', KEY_B));
  await nee(deleteDoc(d(b, 'secrets', KEY_A)));
  await nee(getDoc(d(b, 'devices', 'u1')));
  await nee(getDocs(collection(b, 'groups', CODE, 'devices')));
  await nee(setDoc(d(b, 'devices', 'u1'), { reader: 'r2', key: KEY_B }));
  await nee(deleteDoc(d(b, 'devices', 'u1')));
});

test('herstelcodes: niet op te vragen, niet bij te maken, alleen passend te koppelen', async () => {
  await ok(meedoen(als('u1'), 'u1', 'r1', KEY_A));
  const b = als('u2');
  await nee(getDocs(collection(b, 'groups', CODE, 'secrets')));
  await nee(setDoc(d(b, 'secrets', KEY_B), { reader: 'r1' }));
  let w = writeBatch(b);
  w.set(d(b, 'secrets', KEY_B), { reader: 'r1' });
  w.set(d(b, 'devices', 'u2'), { reader: 'r1', key: KEY_B });
  await nee(w.commit());
  await nee(meedoen(b, 'u2', 'r1', KEY_B));
  await nee(setDoc(d(b, 'secrets', KEY_A), { reader: 'r1' }));
  await nee(setDoc(d(b, 'devices', 'u2'), { reader: 'r1', key: KEY_C }));
  await ok(meedoen(b, 'u2', 'r2', KEY_B, 'Bram'));
  await nee(setDoc(d(b, 'devices', 'u2'), { reader: 'r1', key: KEY_B }));
  await nee(setDoc(d(b, 'secrets', KEY_C), { reader: 'r2' }));
  // met de juiste code wel: nieuwe telefoon
  const nieuw = als('u3');
  await ok(getDoc(d(nieuw, 'secrets', KEY_A)));
  await ok(setDoc(d(nieuw, 'devices', 'u3'), { reader: 'r1', key: KEY_A }));
  await ok(vink(nieuw, 'r1', 'y2026', '0101', 1));
});

test('na verwijderen geeft een oud toestel geen toegang tot een hergebruikt id', async () => {
  const a = als('u1'), oud = als('u3');
  await ok(meedoen(a, 'u1', 'r1', KEY_A));
  await ok(setDoc(d(oud, 'devices', 'u3'), { reader: 'r1', key: KEY_A }));
  await nee(deleteDoc(d(a, 'readers', 'r1')));
  await nee(deleteDoc(d(a, 'secrets', KEY_A)));
  await ok(weg(a, 'u1', 'r1', KEY_A));
  await ok(meedoen(als('u2'), 'u2', 'r1', KEY_B, 'Bram'));
  await nee(vink(oud, 'r1', 'y2026', '0101', 1));
});

test('een vol jaar (alles afgevinkt, meerdere jaren) blijft binnen de grenzen van de regels', async () => {
  const a = als('u1');
  await ok(meedoen(a, 'u1', 'r1', KEY_A));
  const dagen = [];
  const lengtes = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let n = 0;
  lengtes.forEach((len, m) => { for (let dag = 1; dag <= len; dag++) { n++; const r = n % 7;
    if (n !== 365 && r !== 6 && r !== 0) dagen.push(String(m + 1).padStart(2, '0') + String(dag).padStart(2, '0')); } });
  for (const jaar of ['y2026', 'y2027', 'y2040'])
    await ok(setDoc(d(a, 'readers', 'r1'), { years: { [jaar]: Object.fromEntries(dagen.map(k => [k, 1])) } }, { merge: true }));
  await ok(vink(a, 'r1', 'y2028', '0229', 1));
  await ok(vink(a, 'r1', 'y2026', '0106', 1)); // bezinningsdag in het NT-plan, leesdag in het chronologische
  for (const dag of ['0230', '0431', '1301', '0100']) await nee(vink(a, 'r1', 'y2026', dag, 1));
  const alles = {};
  lengtes.forEach((len, m) => { for (let dag = 1; dag <= len; dag++) alles[String(m + 1).padStart(2, '0') + String(dag).padStart(2, '0')] = 1; });
  await ok(setDoc(d(a, 'readers', 'r1'), { years: { y2027: alles } }, { merge: true }));
});

const gedachte = (db, reader, extra = {}, id) => {
  const t = { reader, year: 'y2026', day: '1221', text: 'Mooi vers.\nTweede regel.', at: serverTimestamp(), ...extra };
  return setDoc(d(db, 'thoughts', id || `${t.reader}_${t.year}_${t.day}`), t);
};

test('gedachten: iedereen in de groep leest, ieder schrijft alleen onder eigen naam', async () => {
  const a = als('u1'), b = als('u2');
  await ok(meedoen(a, 'u1', 'r1', KEY_A));
  await ok(meedoen(b, 'u2', 'r2', KEY_B, 'Bram'));
  await ok(gedachte(a, 'r1'));
  await ok(gedachte(a, 'r1', { text: 'Aangepast' }));
  await ok(getDocs(collection(b, 'groups', CODE, 'thoughts')));
  await nee(getDocs(collection(env.unauthenticatedContext().firestore(), 'groups', CODE, 'thoughts')));
  await nee(gedachte(b, 'r1'));
  await nee(deleteDoc(d(b, 'thoughts', 'r1_y2026_1221')));
  await nee(gedachte(b, 'r2', {}, 'r1_y2026_1221'));
  for (const fout of [{ text: '' }, { text: ' \n ' }, { text: 'x'.repeat(501) }, { text: 5 }, { day: '0230' }, { day: '12211221' }, { year: 'y1999' }, { at: new Date(0) }, { extra: 1 }])
    await nee(gedachte(a, 'r1', fout));
  await ok(gedachte(a, 'r1', { text: 'x'.repeat(500), day: '1219' }));
  await ok(deleteDoc(d(a, 'thoughts', 'r1_y2026_1221')));
});

test('reacties: onder eigen naam bij een bestaande gedachte; eigenaar van de gedachte mag opruimen', async () => {
  const a = als('u1'), b = als('u2'), c = als('u3');
  await ok(meedoen(a, 'u1', 'r1', KEY_A));
  await ok(meedoen(b, 'u2', 'r2', KEY_B, 'Bram'));
  await ok(meedoen(c, 'u3', 'r3', KEY_C, 'Cas'));
  await ok(gedachte(a, 'r1'));
  const T = 'r1_y2026_1221';
  const reactie = (db, id, reader, extra = {}) => setDoc(d(db, 'replies', id), { reader, thought: T, text: 'Amen', at: serverTimestamp(), ...extra });
  await ok(reactie(b, 'x1', 'r2'));
  await ok(reactie(a, 'x2', 'r1', { text: 'x'.repeat(300) }));
  await ok(getDocs(collection(c, 'groups', CODE, 'replies')));
  await nee(getDocs(collection(env.unauthenticatedContext().firestore(), 'groups', CODE, 'replies')));
  await nee(reactie(c, 'x3', 'r2'));
  for (const fout of [{ text: '' }, { text: ' ' }, { text: 'x'.repeat(301) }, { thought: 'bestaat_niet' }, { thought: 5 }, { at: new Date(0) }, { extra: 1 }])
    await nee(reactie(c, 'x3', 'r3', fout));
  await nee(reactie(b, 'x1', 'r2', { text: 'gewijzigd' }));
  await nee(deleteDoc(d(c, 'replies', 'x1')));
  await ok(deleteDoc(d(a, 'replies', 'x2')));
  // de schrijver van de gedachte ruimt alles in een keer op
  const w = writeBatch(a);
  w.delete(d(a, 'replies', 'x1'));
  w.delete(d(a, 'thoughts', T));
  await ok(w.commit());
});
