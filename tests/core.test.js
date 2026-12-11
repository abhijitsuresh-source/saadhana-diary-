'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../assets/sync-core.js');
const { blob, pullFromRows } = require('./fixtures.js');

const canon = b => C.fromPull(pullFromRows(C.toRows(b)));
const sameRows = (a, b) => assert.equal(C.stable(C.toRows(a)), C.stable(C.toRows(b)));

test('round trip keeps every field the app uses', () => {
  const b = blob(), back = canon(b);
  assert.equal(back.since, '2026-11-27');
  assert.deepEqual(back.profile.name, 'Abhijit');
  assert.equal(back.profile.malaSize, 108);                     // numeric string becomes a number, same meaning
  assert.equal(back.sadhanas.length, 6);
  assert.deepEqual(back.sadhanas.map(s => s.id), [...b.sadhanas.map(s => s.id)].sort());
  const t = back.sadhanas.find(s => s.kind === 'tithi');
  assert.deepEqual(t.tithis, [10, 25]);
  assert.equal(t.completedOn, '2026-12-01');
  assert.equal(t.closing, 'Purnahuti done');
  assert.deepEqual(t.futureField, { keep: 'me' });               // unknown fields survive in `extra`
  assert.equal(t.practices[0].extraThing, 7);
  const daily = back.sadhanas.find(s => s.kind === 'daily');
  assert.deepEqual(daily.practices.map(p => p.name), ['Hanuman Chalisa', 'Om Namah Shivaya japa']);  // order kept
  assert.equal(back.sadhanas.find(s => s.kind === 'collective').group, 'Devi Sangha');
  assert.equal(back.sadhanas.find(s => s.kind === 'purpose').totalTarget, 10800);
  assert.equal(back.logs['2026-12-09'].lq1aaaaa100005.note, 'extra field kept');
  assert.deepEqual(back.logs['2026-12-09'].lq1aaaaa100003, { status: 'skipped', count: 0, time: '' });
  assert.equal(back.entries[1].count, undefined);                // no count stays "no count"
  assert.deepEqual(back.times, { '2026-12-09': { morning: '06:45', evening: '18:40' } });
});

test('orphan logs are dropped and reported, not sent', () => {
  const rows = C.toRows(blob());
  assert.equal(Object.keys(rows.logs).length, 5);
  assert.ok(!Object.keys(rows.logs).some(k => k.includes('ghost')));
  assert.equal(rows.skipped, 1);
});

test('conversion is stable: converting twice changes nothing', () => {
  const once = canon(blob());
  sameRows(once, canon(once));
});

test('out of range or malformed values are cleaned, never sent raw', () => {
  const b = blob();
  b.profile.age = '999'; b.profile.malaSize = '0'; b.profile.bgTransparency = '150';
  b.sadhanas[0].endDate = '2026-01-01';                         // before start: dropped
  b.sadhanas.push({ id: 'bad', name: 'No date', kind: 'daily', practices: [] });
  b.entries.push({ id: 'bad2', date: 'tomorrow', note: 'x' });
  const r = C.toRows(b);
  assert.equal(r.profile.age, null); assert.equal(r.profile.mala_size, null); assert.equal(r.profile.bg_transparency, null);
  assert.equal(r.sadhanas.lq1aaaaa000001.end_date, null);
  assert.ok(!r.sadhanas.bad); assert.ok(!r.entries.bad2);
  assert.ok(r.skipped >= 3);
});

test('background path is only sent while a background image is set', () => {
  const b = blob(); b.profile.bgPath = 'u/bg-1.jpg';
  assert.equal(C.toRows(b).profile.bg_path, null);
  b.profile.bgImage = 'https://signed.example/x'; assert.equal(C.toRows(b).profile.bg_path, 'u/bg-1.jpg');
  b.profile.bgImage = ''; assert.equal(C.toRows(b).profile.bg_path, null);
});

test('diff sends only what changed', () => {
  const b = blob(), base = C.toRows(b);
  assert.ok(C.diff(base, C.toRows(b)).empty);

  b.logs['2026-12-10'] = { lq1aaaaa100001: { status: 'done', count: 108, time: '06:01' } };
  let d = C.diff(base, C.toRows(b));
  assert.equal(d.count, 1);
  assert.equal(d.payload.up.logs.length, 1);
  assert.equal(d.payload.up.logs[0].log_date, '2026-12-10');

  const b2 = blob(); delete b2.logs['2026-12-09'].lq1aaaaa100002;
  d = C.diff(base, C.toRows(b2));
  assert.deepEqual(d.payload.del.logs, [{ log_date: '2026-12-09', practice_id: 'lq1aaaaa100002' }]);
  assert.equal(d.count, 1);

  const b3 = blob(); b3.sadhanas = b3.sadhanas.filter(s => s.id !== 'lq1aaaaa000004');
  d = C.diff(base, C.toRows(b3));
  assert.deepEqual(d.payload.del.sadhanas, [{ id: 'lq1aaaaa000004' }]);
  assert.equal(d.payload.del.practices.length, 2);

  const b4 = blob(); b4.profile.name = 'Changed';
  d = C.diff(base, C.toRows(b4));
  assert.equal(d.count, 1); assert.equal(d.payload.profile.name, 'Changed');
});

test('applyChunk reproduces the target state, including cascades', () => {
  const b = blob(), empty = C.emptyRows();
  let snap = empty;
  for (const c of C.chunk(C.diff(empty, C.toRows(b)).payload)) snap = C.applyChunk(snap, c);
  assert.equal(C.stable(snap.logs), C.stable(C.toRows(b).logs));
  const b2 = blob(); b2.sadhanas = b2.sadhanas.filter(s => s.id !== 'lq1aaaaa000001');
  for (const c of C.chunk(C.diff(snap, C.toRows(b2)).payload)) snap = C.applyChunk(snap, c);
  assert.ok(!snap.practices.lq1aaaaa100001);
  assert.ok(!snap.logs['2026-12-08|lq1aaaaa100001']);            // its logs went with it
  assert.equal(C.diff(snap, C.toRows(b2)).empty, true);
});

test('large payloads are split into several requests', () => {
  const b = blob();
  for (let i = 0; i < 4000; i++) {
    const d = new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10);
    (b.logs[d] = b.logs[d] || {}).lq1aaaaa100001 = { status: 'done', count: 108, time: '' };
  }
  const chunks = C.chunk(C.diff(C.emptyRows(), C.toRows(b)).payload, 1500);
  assert.ok(chunks.length >= 4);
  assert.equal(chunks[0].up.logs.length, 0);                      // parents travel first
  assert.ok(chunks.slice(1).every(c => c.up.logs.length <= 1500));
});

test('older local diary merges into an account without overwriting anything', () => {
  const server = canon(blob());
  const legacy = blob();
  legacy.sadhanas.push({ id: 'lq9only', name: 'Only on this device', kind: 'daily', startDate: '2026-12-01',
    practices: [{ id: 'lq9onlyp', name: 'Mala', target: 108, unit: 'mala', sitting: 'morning', time: '' }] });
  legacy.logs['2026-12-02'] = { lq9onlyp: { status: 'done', count: 108, time: '' } };
  legacy.logs['2026-12-09'].lq1aaaaa100001 = { status: 'done', count: 1, time: '' };   // conflicts: server wins
  legacy.entries.push({ id: 'lq9entry', date: '2026-12-03', mantra: 'Om', count: 10, note: '' });
  legacy.profile.name = 'Different'; legacy.profile.age = '40'; legacy.since = '2026-10-23';
  const { data, added } = C.mergeLegacy(server, legacy);
  assert.equal(added, 3);
  assert.ok(data.sadhanas.some(s => s.id === 'lq9only'));
  assert.equal(data.logs['2026-12-09'].lq1aaaaa100001.count, 108);
  assert.equal(data.profile.name, 'Abhijit');
  assert.equal(data.since, '2026-10-23');
  assert.equal(C.mergeLegacy(data, legacy).added, 0);              // running it again adds nothing
});

test('isEmpty', () => {
  assert.ok(C.isEmpty({ sadhanas: [], logs: {}, entries: [] }));
  assert.ok(!C.isEmpty(blob()));
});
