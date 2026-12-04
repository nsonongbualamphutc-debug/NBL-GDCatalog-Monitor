/**
 * ระบบบันทึกผู้เข้าชม · ศูนย์ตรวจสถานะข้อมูล GD Catalog จังหวัดหนองบัวลำภู
 * © 2569 สำนักงานสถิติจังหวัดหนองบัวลำภู
 *
 * วิธีติดตั้ง (ครั้งเดียว)
 * 1) สร้าง Google Sheet ใหม่ → เมนู ส่วนขยาย → Apps Script
 * 2) ลบโค้ดเดิม วางโค้ดนี้ทั้งหมด → กดบันทึก
 * 3) เลือกฟังก์ชัน setup แล้วกด "เรียกใช้" → อนุญาตสิทธิ์
 *    ดู "รหัสอ่านข้อมูล" ในบันทึกการดำเนินการ (Execution log)
 * 4) การทำให้ใช้งานได้ → การทำให้ใช้งานได้รายการใหม่ → ประเภท "เว็บแอป"
 *    ดำเนินการในฐานะ: ฉัน · ผู้ที่มีสิทธิ์เข้าถึง: ทุกคน → กดทำให้ใช้งานได้
 * 5) คัดลอก URL ที่ลงท้ายด้วย /exec ไปวางในหน้าผู้ดูแล → ผู้เข้าชม
 *
 * ข้อมูลที่เก็บ: ชื่อหน่วยงาน ประเภท จังหวัด วัตถุประสงค์ หน้าที่เข้า อุปกรณ์ และรหัสเครื่องแบบสุ่ม
 * ไม่เก็บชื่อบุคคล อีเมล เบอร์โทร หรือ IP
 */

const SHEET = 'visits';
const HEAD = ['เวลา', 'รหัสเครื่อง', 'ประเภทการบันทึก', 'ในหรือนอกจังหวัด', 'จังหวัด',
  'ประเภทหน่วยงาน', 'ชื่อหน่วยงาน', 'วัตถุประสงค์', 'หน้า', 'อุปกรณ์'];
const KINDS = ['reg', 'visit'];
const PAGES = ['index', 'guide', 'convert'];

function setup() {
  sheet_();
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ADMIN_KEY')) {
    p.setProperty('ADMIN_KEY', Utilities.getUuid().replace(/-/g, '').slice(0, 24));
  }
  Logger.log('รหัสอ่านข้อมูล (นำไปวางในหน้าผู้ดูแล): ' + p.getProperty('ADMIN_KEY'));
}

/** สร้างรหัสอ่านข้อมูลใหม่ (ใช้เมื่อสงสัยว่ารหัสรั่ว) */
function resetKey() {
  PropertiesService.getScriptProperties().deleteProperty('ADMIN_KEY');
  setup();
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) sh = ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
  }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** ตัดความยาว และกันสูตรใน Sheet (ข้อความที่ขึ้นต้นด้วย = + - @) */
function txt_(v, n) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 120);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function clean_(r) {
  if (!r || typeof r !== 'object') return null;
  const vid = txt_(r.vid, 40);
  const kind = KINDS.indexOf(r.kind) >= 0 ? r.kind : '';
  const scope = r.scope === 'in' ? 'ในจังหวัด' : r.scope === 'out' ? 'ต่างจังหวัด' : '';
  if (!/^[a-z0-9-]{8,40}$/i.test(vid) || !kind || !scope) return null;
  const now = Date.now();
  let ts = Number(r.ts) || now;
  if (ts > now + 6e5 || ts < now - 14 * 864e5) ts = now; // เวลาจากเครื่องผิดปกติ → ใช้เวลาเซิร์ฟเวอร์
  return [
    new Date(ts), vid, kind, scope,
    txt_(r.scope === 'in' ? 'หนองบัวลำภู' : r.prov, 40),
    txt_(r.type, 60), txt_(r.org, 150), txt_(r.purpose, 80),
    PAGES.indexOf(r.page) >= 0 ? r.page : 'index',
    txt_(r.dev, 20)
  ];
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const list = (Array.isArray(body.batch) ? body.batch : [body]).slice(0, 20);
    const cache = CacheService.getScriptCache();
    // กันข้อมูลขยะ/ส่งถล่ม: รับไม่เกิน 600 รายการต่อชั่วโมงทั้งระบบ (ใช้งานจริงไม่ถึง)
    const hk = 'h_' + Math.floor(Date.now() / 3600e3);
    const used = Number(cache.get(hk) || 0);
    if (used >= 600) return json_({ ok: true, n: 0, limited: true });
    const rows = [];
    list.forEach(function (r) {
      const v = clean_(r);
      if (!v) return;
      // กันส่งซ้ำ: เครื่องเดียวกัน หน้าเดียวกัน บันทึก "visit" ได้ 1 ครั้งต่อ 30 นาที
      if (v[2] === 'visit') {
        const k = 'v_' + v[1] + '_' + v[8];
        if (cache.get(k)) return;
        cache.put(k, '1', 1800);
      }
      rows.push(v);
    });
    if (rows.length) cache.put(hk, String(used + rows.length), 3700);
    if (rows.length) {
      const lock = LockService.getScriptLock();
      lock.waitLock(8000);
      try {
        const sh = sheet_();
        sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEAD.length).setValues(rows);
      } finally {
        lock.releaseLock();
      }
    }
    return json_({ ok: true, n: rows.length });
  } catch (err) {
    return json_({ ok: false, err: String(err && err.message || err) });
  }
}

function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.action === 'stats') {
    const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
    if (!key || q.key !== key) return json_({ ok: false, err: 'key' });
    const sh = sheet_();
    const last = sh.getLastRow(), n = last - 1;
    if (n <= 0) return json_({ ok: true, rows: [], total: 0, from: 0 });
    const since = Number(q.since) || 0;
    // แถวเรียงตามเวลาที่บันทึก → หาแถวแรกของช่วงที่ขอด้วยการค้นหาแบบแบ่งครึ่ง (อ่านเร็วแม้ข้อมูลหลายแสนแถว)
    const tAt = r => { const v = sh.getRange(r, 1).getValue(); return v instanceof Date ? v.getTime() : Date.parse(v) || 0; };
    let lo = 2, hi = last;
    if (since > 0) { while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (tAt(mid) < since) lo = mid + 1; else hi = mid; } if (tAt(lo) < since) lo = last + 1; }
    const MAX = 120000; // อ่านได้สูงสุดต่อครั้ง (กันเกินเวลา 6 นาทีของ Apps Script)
    const start = Math.max(lo, last - MAX + 1), cnt = last - start + 1;
    const rows = [];
    if (cnt > 0) sh.getRange(start, 1, cnt, HEAD.length).getValues().forEach(function (v) {
      const t = v[0] instanceof Date ? v[0].getTime() : Date.parse(v[0]) || 0;
      if (t < since) return;
      rows.push([t, v[1], v[2], v[3] === 'ในจังหวัด' ? 'in' : 'out', v[4], v[5], v[6], v[7], v[8], v[9]]);
    });
    return json_({ ok: true, rows: rows, total: n, from: since, cut: start > lo, sheet: SpreadsheetApp.getActiveSpreadsheet().getUrl() });
  }
  return json_({ ok: true, ping: 'gdhm-visitor', v: 1 });
}
