import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const window = {};
new Function('window', readFileSync(new URL('../plan-chrono.js', import.meta.url), 'utf8'))(window);

// Alle (boek, hoofdstuk)-paren in het rooster.
function hoofdstukken(dagen) {
  const uit = [];
  for (const dag of dagen) {
    let boek;
    for (const deel of dag.split(';')) {
      const m = deel.trim().match(/^((?:\d )?\p{L}{3,})\s*(.*)$/u);
      if (m) boek = m[1];
      const ref = (m ? m[2] : deel.trim()) || '1';
      uit.push(boek + ' ' + parseInt(ref, 10));
    }
  }
  return uit;
}

test('chronologisch rooster: 547 dagen met alle 1189 hoofdstukken van 66 boeken', () => {
  const dagen = window.CHRONO;
  assert.equal(dagen.length, 547);
  assert.equal(dagen[0], 'Genesis 1; 2');
  assert.equal(dagen[546], 'Openbaring 20; 21; 22');
  const alle = new Set(hoofdstukken(dagen));
  assert.equal(alle.size, 1189);
  assert.equal(new Set([...alle].map(h => h.replace(/ \d+$/, ''))).size, 66);
});
