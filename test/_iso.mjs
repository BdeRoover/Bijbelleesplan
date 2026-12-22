import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, collection, setDoc, onSnapshot, query, orderBy, limit, serverTimestamp, getDocsFromServer } from 'firebase/firestore';
const env = await initializeTestEnvironment({ projectId: 'demo-bijbel', firestore: { host: '127.0.0.1', port: 8080, rules: "service cloud.firestore{match /databases/{d}/documents{match /{a=**}{allow read,write: if true;}}}" } });
const wacht = ms => new Promise(r => setTimeout(r, ms));
for (const [naam, metDoc, stempel] of [['query+doc, serverTimestamp', true, true], ['alleen query, serverTimestamp', false, true], ['query+doc, gewone tijd', true, false]]) {
  let weg = 0, server = 0;
  for (let i = 0; i < 30; i++) {
    const db = env.authenticatedContext('u').firestore(), col = collection(db, `t${naam.length}_${i}`), ref = doc(col, 'x');
    let n = -1;
    const stop = [onSnapshot(query(col, orderBy('at', 'desc'), limit(100)), s => { n = s.size; })];
    await wacht(150);
    if (metDoc) stop.push(onSnapshot(ref, () => {}));
    await wacht(Math.random() * 100);
    await setDoc(ref, { at: stempel ? serverTimestamp() : new Date() });
    await wacht(400);
    if (n !== 1) { weg++; server += (await getDocsFromServer(col)).size; }
    stop.forEach(f => f());
  }
  console.log(`${naam}: ${weg}/30 keer uit beeld (daarvan nog op de server: ${server})`);
}
await env.cleanup(); process.exit(0);
