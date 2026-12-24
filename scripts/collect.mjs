// =====================================================================
//  NBL Data Health Monitor — ตัวเก็บข้อมูลอัตโนมัติ (รันบน GitHub Actions)
//  ดึงข้อมูลจาก nongbualamphu.gdcatalog.go.th และ gdcatalog.go.th (องค์กร: จังหวัดหนองบัวลำภู)
//  แล้วบันทึกเป็นไฟล์ JSON ในโฟลเดอร์ data/ ให้แดชบอร์ดอ่าน
//  ใช้เกณฑ์ตรวจชุดเดียวกับ index.html (อ่านบล็อก CORE จาก index.html โดยตรง)
// =====================================================================
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.env.ROOT_DIR || process.cwd();
const DATA = path.join(ROOT, 'data');
const NOW = Date.now();
const bkkDate = (t = NOW) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
const TODAY = bkkDate();
const FORCE = process.env.FORCE === '1';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------- load shared logic from index.html ----------
const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
const core = html.match(/\/\*CORE-START\*\/([\s\S]*?)\/\*CORE-END\*\//)[1];
const DEF = Function('return ' + html.match(/const DEF=(\{[^;]*\});/)[1])();
const CFG = Object.assign({}, DEF);
// admin-controlled target year (data/config.json written by admin.html)
let ADM = {};
try { const ac = ADM = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'config.json'), 'utf8')); if (ac.target) { if (ac.target.auto === false && +ac.target.year > 2500) CFG.cur = +ac.target.year; /* auto = ปีงบประมาณ (DEF.cur) */ if (+ac.target.back > 0) CFG.back = +ac.target.back; } } catch {}
const S = { orgs: {}, store: { prov: { orgs: [], raw: [], ok: false }, nat: { orgs: [], raw: [], ok: false } }, deep: {} };
if (ADM.exempt && typeof ADM.exempt === 'object') S.exempt = ADM.exempt; // ชุดข้อมูลเอกสารที่ผู้ดูแลยกเว้น — ไม่นับในตัวเลขรวม
const C = Function('CFG', 'S', core + '\nreturn {SRCS,analyze,scoped,ISSUES,toBE,tsOf,yearColOf,yearsOfVal,PBI:typeof PBI!=="undefined"?PBI:{},pbiUrlFor:typeof pbiUrlFor!=="undefined"?pbiUrlFor:null};')(CFG, S);
const API = k => C.SRCS[k].site + '/api/3/action/';

// ---------- http ----------
async function get(url, tries = 3) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (NBL-Data-Health-Monitor; +github actions)', Accept: 'application/json' }, signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j.success) throw new Error('API error');
      return j.result;
    } catch (e) { err = e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
  }
  throw new Error(url + ' → ' + err.message);
}
async function pool(items, n, fn) {
  let i = 0; const out = [];
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { out[k] = null; } } }));
  return out;
}
async function searchAll(k) {
  const fq = C.SRCS[k].fq ? '&fq=' + encodeURIComponent(C.SRCS[k].fq) : '';
  let start = 0, count = Infinity, out = [];
  while (start < count) {
    const r = await get(API(k) + 'package_search?rows=1000&start=' + start + fq + '&sort=metadata_created%20desc');
    count = r.count; out = out.concat(r.results); start += 1000; if (!r.results.length) break;
  }
  // Catalog ตอบว่างหรือไม่ครบ → ถือว่ารอบนี้ล้มเหลว (กันบันทึกว่าชุดข้อมูลถูกลบทั้งหมด)
  if (!out.length || out.length < count) throw new Error(`${k}: ได้ข้อมูลไม่ครบ ${out.length}/${count}`);
  return out;
}

// ---------- file helpers ----------
async function readJSON(f, d) { try { return JSON.parse(await fs.readFile(path.join(DATA, f), 'utf8')); } catch { return d; } }
const changed = [];
async function writeJSON(f, obj) {
  const txt = JSON.stringify(obj);
  let old = null; try { old = await fs.readFile(path.join(DATA, f), 'utf8'); } catch {}
  if (old === txt) return false;
  await fs.writeFile(path.join(DATA, f), txt); changed.push(f); return true;
}
const cut = (s, n) => (s == null ? s : String(s).slice(0, n));

// ---------- trim package (keep only what the dashboard uses) ----------
function trim(p, nat) {
  const o = p.organization || {};
  const t = {
    id: p.id, name: p.name, title: p.title,
    organization: { name: o.name, title: o.title, image_url: o.image_url },
    groups: (p.groups || []).map(g => ({ title: g.title || g.display_name || g.name })),
    resources: (p.resources || []).filter(r => r.state !== 'deleted').map(r => ({
      id: r.id, name: cut(r.name, 200), description: cut(r.description, 300), format: r.format, url: r.url, url_type: r.url_type,
      created: r.created, last_modified: r.last_modified, metadata_modified: r.metadata_modified, datastore_active: !!r.datastore_active })),
    num_resources: p.num_resources, num_tags: p.num_tags,
    metadata_created: p.metadata_created, metadata_modified: p.metadata_modified, notes: cut(p.notes, 300)
  };
  for (const k of ['first_year_of_data', 'last_year_of_data', 'last_updated_date', 'data_type', 'data_format', 'update_frequency_interval', 'update_frequency_unit',
    'geo_coverage', 'maintainer', 'maintainer_email', 'data_source', 'unit_of_measure', 'license_id', 'objective',
    // Metadata ส่วนหลัก/เสริม ตามแบบฟอร์ม GD Catalog (ใช้ตรวจ Metadata ตามมาตรฐาน สพร.)
    'data_category', 'accessible_condition', 'data_classification', 'data_language', 'license_id_other', 'update_frequency_unit_other',
    'geo_coverage_other', 'data_format_other', 'disaggregate', 'unit_of_multiplier', 'geographic_data_set', 'equivalent_scale'])
    if (p[k] != null) t[k] = typeof p[k] === 'string' ? cut(p[k], 300) : p[k];
  if (nat) t.extras = (p.extras || []).filter(e => e.key === 'source_dataset_id' || e.key === 'harvest_url');
  return t;
}

// =====================================================================
await fs.mkdir(DATA, { recursive: true });
const meta = await readJSON('meta.json', {});
log('fetch provincial catalog…');
const [orgsRaw, provRaw] = await Promise.all([get(API('prov') + 'organization_list?all_fields=true&include_dataset_count=true&limit=1000'), searchAll('prov')]);
let natRaw = [], natOk = true;
try { log('fetch national catalog…'); natRaw = await searchAll('nat'); } catch (e) { natOk = false; log('national failed:', e.message); }
log(`prov ${provRaw.length} · orgs ${orgsRaw.length} · nat ${natRaw.length}`);

const orgs = orgsRaw.map(o => ({ name: o.name, title: o.title, image_url: o.image_url, image_display_url: o.image_display_url, package_count: o.package_count }));
const prov = provRaw.map(p => trim(p, false));
const nat = natOk ? natRaw.map(p => trim(p, true)) : (await readJSON('nat.json', { raw: [] })).raw;
const dataChanged = [await writeJSON('prov.json', { orgs, raw: prov }), natOk ? await writeJSON('nat.json', { raw: nat }) : false].some(Boolean);

S.store.prov = { orgs, raw: prov, ok: true };
S.store.nat = { orgs: [], raw: nat, ok: true };

// ---------- events (diff against previous state) ----------
const state = await readJSON('state.json', null);
let events = await readJSON('events.json', []);
const newState = { prov: {}, nat: {} };
for (const [k, L] of [['prov', prov], ['nat', nat]]) {
  for (const p of L) newState[k][p.id] = [p.metadata_modified, p.resources.map(r => r.id.slice(0, 8))];
  if (!state || !state[k]) continue;
  const old = state[k], byId = Object.fromEntries(L.map(p => [p.id, p]));
  for (const p of L) {
    const o = old[p.id], org = p.organization.title;
    if (!o) { events.push({ ts: NOW, src: k, type: 'new', id: p.id, title: p.title, org }); continue; }
    const had = new Set(o[1]);
    const add = p.resources.filter(r => !had.has(r.id.slice(0, 8)));
    if (add.length) events.push({ ts: NOW, src: k, type: 'imp', id: p.id, title: p.title, org, res: add.slice(0, 3).map(r => (r.name || 'ไฟล์') + ' (' + (r.format || '-') + ')').join(', ') + (add.length > 3 ? ' +' + (add.length - 3) : '') });
  }
  for (const id in old) if (!byId[id]) events.push({ ts: NOW, src: k, type: 'del', id, title: (state.titles && state.titles[id]) || id });
}
newState.titles = Object.fromEntries([...prov, ...nat].map(p => [p.id, p.title]));
events = events.slice(-1500);
await writeJSON('state.json', newState);
await writeJSON('events.json', events);

// ---------- views (tracking_summary) — every 6 h ----------
let views = await readJSON('views.json', { updatedAt: 0, map: {}, daily: {} });
if (FORCE || NOW - (views.updatedAt || 0) > 6 * 3600e3) {
  log('views…');
  const jobs = [...prov.map(p => ['prov', p.id]), ...nat.map(p => ['nat', p.id])];
  const res = await pool(jobs, 8, async ([k, id]) => { const r = await get(API(k) + 'package_show?id=' + id + '&include_tracking=true', 2); const t = r.tracking_summary || {}; return [+t.total || 0, +t.recent || 0]; });
  const map = Object.assign({}, views.map);
  jobs.forEach(([, id], i) => { if (res[i]) map[id] = res[i]; });
  const sum = L => L.reduce((a, p) => { const v = map[p.id]; return v ? [a[0] + v[0], a[1] + v[1]] : a; }, [0, 0]);
  CFG.prov = true;
  const day = {}; for (const k of ['prov', 'nat']) { day[k] = sum(C.scoped(k).raw); day[k + '_all'] = sum(k === 'prov' ? prov : nat); }
  views = { updatedAt: NOW, map, daily: Object.assign({}, views.daily, { [TODAY]: day }) };
  const keys = Object.keys(views.daily).sort(); keys.slice(0, Math.max(0, keys.length - 730)).forEach(d => delete views.daily[d]);
  await writeJSON('views.json', views);
}

// ---------- deep content check (DataStore) ----------
// ตรวจเต็มวันละครั้ง + ทุกรอบตรวจเฉพาะไฟล์ที่ถูกแก้ไขหลังการตรวจครั้งก่อน (ไฟล์อัปเดตแล้วสถานะตามทันในรอบถัดไป)
let deep = await readJSON('deep.json', { updatedAt: 0, map: {} });
{
  const full = FORCE || NOW - (deep.updatedAt || 0) > 20 * 3600e3;
  const map0 = full ? {} : (deep.map || {});
  const rm = r => Math.max(C.tsOf(r.metadata_modified), C.tsOf(r.last_modified), C.tsOf(r.created));
  const R = [];
  for (const p of prov) for (const r of p.resources || []) {
    if (r.state === 'deleted' || !(r.datastore_active || /^(csv|xlsx?|tsv)$/i.test(String(r.format || '').trim()))) continue;
    const o = map0[r.id];
    if (full || !o || rm(r) > (o.at || deep.updatedAt || 0)) R.push(r.id);
  }
  if (R.length) {
    log('deep check ' + (full ? 'full' : 'changed') + ' ' + R.length + ' files…');
    const out = await pool(R, 6, async id => {
      let a; try { a = await get(API('prov') + 'datastore_search?resource_id=' + id + '&limit=0', 1); } catch { return null; }
      const fields = (a.fields || []).filter(f => f.id !== '_id');
      const names = fields.map(f => f.id);
      const enc = !names.some(n => /Ã|à¸|à¹|�/.test(n));
      const yc = C.yearColOf(names);
      let ys = [], yok = false;
      if (yc) {
        try {
          // distinct=true ของ CKAN คืนค่าไม่ครบบางครั้ง → อ่านทั้งคอลัมน์ปี (ไม่เกิน 32000 แถว) แล้วเสริมด้วย distinct เรียงขึ้น/ลง
          const u = API('prov') + 'datastore_search?resource_id=' + id + '&fields=' + encodeURIComponent(yc);
          const set = new Set();
          const b = await get(u + '&limit=32000', 2);
          for (const rec of b.records || []) C.yearsOfVal(rec[yc], set, CFG.cur + 1);
          if ((a.total || 0) > 32000) for (const so of ['asc', 'desc']) {
            try { const c = await get(u + '&distinct=true&limit=1000&sort=' + encodeURIComponent(yc + ' ' + so), 1); for (const rec of c.records || []) C.yearsOfVal(rec[yc], set, CFG.cur + 1); } catch {}
          }
          ys = [...set].sort(); yok = true;
        } catch {}
      }
      // ถ้าอ่านค่าปีไม่สำเร็จ ไม่นับว่ามีคอลัมน์ปี (กันการแจ้งเตือนผิด)
      return { n: a.total || 0, f: fields.length, yc: yok ? yc : null, ys, enc, at: NOW };
    });
    const map = Object.assign({}, map0); R.forEach((id, i) => { if (out[i]) map[id] = out[i]; });
    const live = new Set(); for (const p of prov) for (const r of p.resources || []) live.add(r.id);
    for (const k of Object.keys(map)) if (!live.has(k)) delete map[k];
    deep = { updatedAt: full ? NOW : (deep.updatedAt || NOW), partialAt: NOW, map };
    await writeJSON('deep.json', deep);
  }
}
S.deep = deep.map || {};

// ---------- ตรวจ resource ที่รายงาน Power BI ใช้ (วันละครั้ง) ----------
// ทุก 3 ชั่วโมง: จำนวนแถวบน Catalog ของ resource ที่ Power BI ใช้ + เวลาที่ข้อมูลเปลี่ยนล่าสุด (tc) ไว้เทียบกับเวลารีเฟรชของ Power BI
let pbic = await readJSON('pbi_check.json', { updatedAt: 0, map: {} });
if (FORCE || NOW - (pbic.updatedAt || 0) > 3 * 3600e3 - 300e3) {
  const items = [];
  for (const P of Object.values(C.PBI || {})) for (const r of P.rows || []) for (const x of r.s || []) if (x.k === 'api' && x.r && x.h) items.push([x.h, x.r]);
  const uniq = [...new Map(items.map(i => [i[1], i])).values()];
  log('pbi check', uniq.length, 'resources');
  const out = await pool(uniq, 4, async ([h, rid]) => {
    try { const a = await get('https://' + h + '/api/3/action/datastore_search?resource_id=' + rid + '&limit=0', 1); return { t: a.total ?? null }; }
    catch (e) { return { e: /404|not found|API error/i.test(e.message) ? 'gone' : 'err' }; }
  });
  const map = {}; uniq.forEach(([, rid], i) => { if (!out[i]) return; const o = out[i], prev = (pbic.map || {})[rid] || {};
    if (o.t != null) o.tc = prev.t != null && prev.t !== o.t ? NOW : (prev.tc || 0);
    else if (o.e === 'err') { if (prev.t != null) o.t = prev.t; o.tc = prev.tc || 0; } // เชื่อมต่อไม่ได้ชั่วคราว → เก็บค่าเดิมไว้เทียบรอบหน้า
    map[rid] = o; });
  pbic = { updatedAt: NOW, map };
  await writeJSON('pbi_check.json', pbic);
}

// ---------- Power BI: เวลารีเฟรชล่าสุดของรายงานแต่ละประเด็น (ทุกรอบ · อ่านจากหน้า Publish to web สาธารณะ ไม่ใช้ token) ----------
{
  const prev = await readJSON('pbi_refresh.json', { reports: {} });
  // ใช้กติกาเดียวกับแดชบอร์ด (pbiUrlFor ในบล็อก CORE): ลิงก์ผู้ดูแล → ลิงก์ที่แนบในชุดข้อมูลของกลุ่ม → ลิงก์ตั้งต้น
  const OV = (ADM.pbiLinks && typeof ADM.pbiLinks === 'object') ? ADM.pbiLinks : {};
  CFG.prov = false; { const sc = C.scoped('prov'); S.orgs = sc.orgs; var DSA = sc.raw.map(C.analyze); }
  const keyOf = u => { try { const r = new URL(u).searchParams.get('r'); const j = JSON.parse(Buffer.from(r, 'base64').toString('utf8')); return /^[0-9a-f-]{36}$/i.test(j.k) ? j.k : null; } catch { return null; } };
  const issues = {}, urls = {}, srcs = {};
  for (const I of C.ISSUES || []) {
    const pu = C.pbiUrlFor ? C.pbiUrlFor(I, DSA.filter(d => d.groups.includes(I.g)), OV[I.g]) : { u: OV[I.g] || I.pbi, src: OV[I.g] ? 'admin' : 'default' };
    const k = pu.u && keyOf(pu.u); if (k) { issues[I.g] = k; urls[I.g] = pu.u; srcs[I.g] = pu.src; }
  }
  const HOSTS = ['https://wabi-south-east-asia-d-primary-api.analysis.windows.net', 'https://wabi-south-east-asia-d-primary-redirect.analysis.windows.net', 'https://api.powerbi.com'];
  const reports = {};
  for (const k of [...new Set(Object.values(issues))]) {
    const old = (prev.reports || {})[k] || {};
    let got = null, err = '';
    for (const h of HOSTS) {
      try {
        const r = await fetch(h + '/public/reports/' + k + '/modelsAndExploration?preferReadOnlySession=true', { headers: { 'X-PowerBI-ResourceKey': k, Accept: 'application/json', Origin: 'https://app.powerbi.com', Referer: 'https://app.powerbi.com/', 'User-Agent': 'Mozilla/5.0 (NBL-Data-Health-Monitor)' }, signal: AbortSignal.timeout(30000) });
        if (!r.ok) { err = 'HTTP ' + r.status; continue; }
        got = await r.json(); break;
      } catch (e) { err = e.message; }
    }
    const m = got && got.models && got.models[0];
    if (!m) { reports[k] = Object.assign({}, old, { ok: false, err: err || 'no model', checkedAt: NOW }); log('pbi refresh', k.slice(0, 8), 'fail', err); continue; }
    const pt = s => { const t = Date.parse(String(s || '').replace(/(\.\d{3})\d*/, '$1') + (/[zZ]|[+-]\d\d:?\d\d$/.test(s || '') ? '' : 'Z')); return isFinite(t) ? t : 0; };
    const last = pt(m.LastRefreshTime) || (/Date\((\d+)\)/.exec(m.lastRefreshTime || '') || [])[1] * 1 || 0;
    const rep = (got.exploration && got.exploration.report) || {};
    const hist = [...new Set([last, ...(old.hist || [])].filter(Boolean))].sort((a, b) => b - a).slice(0, 20);
    reports[k] = { ok: true, model: m.displayName || '', last, published: pt(rep.lastUpdatedTime), status: m.lastRefreshStatus ?? null,
      pages: ((got.exploration && got.exploration.sections) || []).length, hist, checkedAt: NOW };
    log('pbi refresh', k.slice(0, 8), m.displayName, new Date(last).toISOString());
  }
  // บันทึกเฉพาะเมื่อมีการเปลี่ยนแปลงจริง (ไม่ให้ commit ทุกชั่วโมงเพราะเวลาตรวจ)
  const strip = o => JSON.stringify({ i: o.issues, s: o.srcs, r: Object.fromEntries(Object.entries(o.reports || {}).map(([k, v]) => [k, { ...v, checkedAt: 0 }])) });
  const next = { updatedAt: NOW, issues, urls, srcs, reports };
  if (strip(next) !== strip(prev) || NOW - (prev.updatedAt || 0) > 6 * 3600e3) await writeJSON('pbi_refresh.json', next);
}

// ---------- daily history of compliance ----------
const history = await readJSON('history.json', []);
function stats(k, provOnly = true) {
  CFG.prov = provOnly;
  const sc = C.scoped(k); S.orgs = sc.orgs;
  const D = sc.raw.map(C.analyze), n = D.length, c = f => D.filter(f).length;
  const orgsOut = {};
  for (const d of D) { const o = orgsOut[d.org] = orgsOut[d.org] || [0, 0, 0, 0]; o[0]++; if (d.status === 'pass') o[1]++; o[2] += d.score; o[3] += d.md; }
  for (const k2 in orgsOut) { const o = orgsOut[k2]; orgsOut[k2] = [o[0], o[1], Math.round(o[2] * 1000 / (o[0] * 3)) / 10, Math.round(o[3] / o[0])]; }
  const issues = {}; for (const I of C.ISSUES) { const L = D.filter(d => d.groups.includes(I.g)); issues[I.g] = [L.length, L.filter(d => d.status === 'pass').length]; }
  return { n, pass: c(d => d.status === 'pass'), c1: c(d => d.c1), c2: c(d => d.c2), c3: c(d => d.c3), api: c(d => d.chan.api > 0), dsx: c(d => d.dsx > 0),
    md: n ? Math.round(D.reduce((a, d) => a + d.md, 0) / n) : 0, late: c(d => d.sched === 'late'), mism: c(d => d.mism), orgs: orgsOut, issues };
}
const entry = { d: TODAY, cfg: [CFG.cur, CFG.back], prov: stats('prov'), prov_all: stats('prov', false) };
if (nat.length) entry.nat = stats('nat');
const hi = history.findIndex(h => h.d === TODAY);
if (hi >= 0) history[hi] = entry; else history.push(entry);
history.sort((a, b) => a.d < b.d ? -1 : 1);
// ลดขนาดประวัติอัตโนมัติ (แดชบอร์ดโหลดไฟล์นี้ทุกครั้ง): เก็บรายหน่วยงาน 120 วันล่าสุด · รายประเด็น 400 วัน · ยอดรวมเก็บ 3 ปี
{ const age = d => (NOW - Date.parse(d + 'T00:00:00+07:00')) / 864e5;
  for (const h of history) { const a = age(h.d); if (a <= 120) continue;
    for (const sc of ['prov', 'prov_all', 'nat']) { const v = h[sc]; if (!v || typeof v !== 'object') continue; delete v.orgs; if (a > 400) delete v.issues; } } }
await writeJSON('history.json', history.slice(-1100));

// ---------- Power BI export: ตารางแบน CSV สำหรับ Power BI (Web.Contents อ่านได้โดยไม่ต้องใช้ Gateway) ----------
{
  const csvCell = v => { if (v == null) return ''; const t = Array.isArray(v) ? v.join(' | ') : String(v); return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const toCSV = (head, rows) => '﻿' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  async function writeText(f, txt) {
    const fp = path.join(DATA, f); await fs.mkdir(path.dirname(fp), { recursive: true });
    let old = null; try { old = await fs.readFile(fp, 'utf8'); } catch {}
    if (old === txt) return false; await fs.writeFile(fp, txt); changed.push(f); return true;
  }
  const issueName = g => { const I = (C.ISSUES || []).find(x => x.g === g); return I ? (I.t || I.name || I.label || g) : g; };
  const DS = [];
  for (const k of ['prov', 'nat']) {
    if (k === 'nat' && !nat.length) continue;
    CFG.prov = false; const sc = C.scoped(k); S.orgs = sc.orgs;
    for (const d of sc.raw.map(C.analyze)) DS.push([k === 'prov' ? 'จังหวัด' : 'GD Catalog ประเทศ', d.id, d.name, d.title, d.org, d.orgTitle, d.lvl === 'prov' ? 'ส่วนราชการจังหวัด' : 'ส่วนกลาง',
      d.type, (d.groups || []).map(issueName), d.status === 'pass' ? 'ผ่านครบ 3 เกณฑ์' : d.status === 'near' ? 'ขาด 1 เกณฑ์' : 'ขาด 2 เกณฑ์ขึ้นไป', d.status === 'pass' ? 1 : 0, d.c1 ? 1 : 0, d.c2 ? 1 : 0, d.c3 ? 1 : 0, d.score,
      d.fy || '', d.ly || '', d.upd || '', d.md, (d.mdMiss || []), d.dict ? 1 : 0, d.nres, (d.fmts || []), d.channel, d.chan ? d.chan.api : 0, d.kind === 'doc' ? 'ต้องแปลงเป็น CSV' : d.kind === 'html' ? 'HTML' : d.kind === 'table' ? 'ตาราง' : 'ไม่มีไฟล์',
      d.freq || '', d.sched, d.lateDays, d.mism ? 1 : 0, (d.anomalies || []), (d.fixes || []), d.mm ? String(d.mm).slice(0, 19) : '', d.url]);
  }
  await writeText('pbi/datasets.csv', toCSV(['แหล่ง', 'dataset_id', 'name', 'ชื่อชุดข้อมูล', 'org', 'หน่วยงาน', 'ระดับ', 'ประเภทข้อมูล', 'ประเด็น',
    'สถานะ', 'ผ่านครบ', 'c1_ย้อนหลัง', 'c2_ปีปัจจุบัน', 'c3_MR', 'คะแนน', 'ปีแรก', 'ปีล่าสุด', 'ปีที่อัปเดต', 'เมตา_pct', 'เมตาที่ขาด', 'มี_dictionary',
    'จำนวนทรัพยากร', 'รูปแบบไฟล์', 'ช่องทาง', 'ทรัพยากร_API', 'กลุ่มไฟล์', 'ความถี่', 'รอบปรับปรุง', 'เลยรอบ_วัน', 'เมตาไม่ตรงไฟล์', 'ความผิดปกติ', 'สิ่งที่ต้องแก้', 'แก้ไขเมตาล่าสุด', 'url'], DS));
  const HR = [];
  for (const h of history) for (const [k, lab] of [['prov', 'จังหวัด·ส่วนราชการจังหวัด'], ['prov_all', 'จังหวัด·ทั้งหมด'], ['nat', 'GD Catalog ประเทศ']]) {
    const P = h[k]; if (!P || !P.n) continue;
    HR.push([h.d, lab, P.n, P.pass, P.c1, P.c2, P.c3, P.md ?? '', P.api ?? '', P.late ?? '', Math.round(P.pass * 1000 / P.n) / 10]);
  }
  await writeText('pbi/history.csv', toCSV(['วันที่', 'ขอบเขต', 'ชุดข้อมูล', 'ผ่านครบ', 'c1_ย้อนหลัง', 'c2_ปีปัจจุบัน', 'c3_MR', 'เมตาเฉลี่ย', 'มี_API', 'เลยรอบ', 'ผ่าน_pct'], HR));
  const OR = []; const P = entry.prov_all || {};
  for (const [o, v] of Object.entries(P.orgs || {})) { const t = (DS.find(r => r[0] === 'จังหวัด' && r[4] === o) || [])[5] || o; const lv = (DS.find(r => r[0] === 'จังหวัด' && r[4] === o) || [])[6] || '';
    OR.push([TODAY, o, t, lv, v[0], v[1], v[0] - v[1], v[2], v[3], v[0] ? Math.round(v[1] * 1000 / v[0]) / 10 : 0]); }
  await writeText('pbi/orgs.csv', toCSV(['วันที่', 'org', 'หน่วยงาน', 'ระดับ', 'ชุดข้อมูล', 'ผ่านครบ', 'ต้องดำเนินการ', 'คะแนนเฉลี่ย_pct', 'เมตาเฉลี่ย', 'ผ่าน_pct'], OR));
  await writeText('pbi/info.csv', toCSV(['อัปเดตเมื่อ', 'ปีเป้าหมาย', 'ย้อนหลัง_ปี', 'ชุดข้อมูล_จังหวัด', 'ชุดข้อมูล_ประเทศ'], [[TODAY, CFG.cur, CFG.back, DS.filter(r => r[0] === 'จังหวัด').length, DS.filter(r => r[0] !== 'จังหวัด').length]]));
}

// ---------- round archive: บันทึกผลสุดท้ายเมื่อพ้นวันกำหนดส่งของแต่ละรอบ ----------
{
  const autoRounds = (R,cur)=>{R=(R||[]).filter(Boolean).slice();if(!cur||R.some(r=>+r.year===+cur))return R;const prev=R.filter(r=>r.due&&+r.year<cur).sort((a,b)=>b.year-a.year)[0];R.push({id:'auto'+cur,name:'ข้อมูลปี '+cur,year:+cur,open:(cur-543)+'-10-01',due:prev?(+prev.due.slice(0,4)+(cur-prev.year))+prev.due.slice(4):'',remind:(prev&&prev.remind)||[14,7,3,1],report:'',note:'สร้างอัตโนมัติเมื่อขึ้นปีงบประมาณใหม่',on:true,auto:true});return R};
  const rounds = autoRounds(ADM.rounds, CFG.cur).filter(r => r && r.id && r.due && r.on !== false);
  let arch = await readJSON('rounds.json', []); if (!Array.isArray(arch)) arch = [];
  let add = 0;
  for (const r of rounds) {
    const end = Date.parse(r.due + 'T23:59:59+07:00');
    if (!(NOW > end) || arch.some(a => a.id === r.id)) continue;
    CFG.prov = false; const sc = C.scoped('prov'); S.orgs = sc.orgs; const D = sc.raw.map(C.analyze);
    arch.push({ id: r.id, name: r.name || r.id, year: r.year || CFG.cur, open: r.open || '', due: r.due, closedAt: NOW, cfg: [CFG.cur, CFG.back],
      prov: entry.prov, prov_all: entry.prov_all,
      ds: D.map(d => [d.id, d.org, d.lvl === 'prov' ? 1 : 0, d.status === 'pass' ? 1 : 0, +d.c1, +d.c2, +d.c3, d.md, d.title]) });
    add++; log('archived round', r.id);
  }
  if (add) await writeJSON('rounds.json', arch);
}

// ---------- meta ----------
if (changed.length || !meta.generatedAt) {
  await writeJSON('meta.json', { generatedAt: NOW, ok: { prov: true, nat: natOk }, counts: { prov: prov.length, nat: nat.length }, viewsAt: views.updatedAt || 0, deepAt: deep.updatedAt || 0, dataChanged });
}
log('changed:', changed.join(', ') || '(none)');
