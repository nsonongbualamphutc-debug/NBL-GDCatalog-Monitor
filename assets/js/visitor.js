/* ระบบลงทะเบียนผู้เข้าชม · GD Catalog Monitor หนองบัวลำภู
 * © 2569 สำนักงานสถิติจังหวัดหนองบัวลำภู
 * <script src="assets/js/visitor.js" data-page="index" data-gate="1" defer></script>
 *   data-gate="1" = แสดงแบบฟอร์มก่อนเข้าชม (หน้าแดชบอร์ด)
 *   ไม่ใส่ data-gate = บันทึกการเข้าชมเงียบ ๆ เฉพาะเครื่องที่เคยกรอกแล้ว (คู่มือ / ตัวแปลง)
 * เก็บเฉพาะข้อมูลหน่วยงาน ไม่เก็บชื่อบุคคล
 */
(() => {
  'use strict';
  const ME = document.currentScript || {};
  const DS = ME.dataset || {};
  const PAGE = DS.page || 'index';
  const GATE = DS.gate === '1';
  const K = 'gdhm.visitor', Q = 'gdhm.vq', DAYK = 'gdhm.vday';
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch (e) { return d } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } }
  };
  const CFG = { on: true, url: '', days: 180 };
  const today = () => new Date(Date.now() + 252e5).toISOString().slice(0, 10);
  const uid = () => {
    try { if (crypto.randomUUID) return crypto.randomUUID() } catch (e) { }
    return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  };
  const dev = () => {
    const coarse = matchMedia && matchMedia('(pointer:coarse)').matches;
    const s = Math.min(screen.width || 0, screen.height || 0);
    return !coarse ? 'คอมพิวเตอร์' : s < 600 ? 'มือถือ' : 'แท็บเล็ต';
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

  /* ---------- โปรไฟล์ที่จำไว้ในเครื่อง ---------- */
  const profile = () => {
    const p = ls.get(K, null);
    if (!p || p.v !== 1 || !p.vid || !p.scope || !p.type || !p.org || !p.purpose) return null;
    if (Date.now() - (p.at || 0) > (Math.max(1, +CFG.days || 180)) * 864e5) return null;
    return p;
  };
  const rec = (p, kind) => ({
    kind, vid: p.vid, scope: p.scope, prov: p.prov || '', type: p.type, org: p.org || '',
    purpose: p.purpose, page: PAGE, dev: dev(), ts: Date.now()
  });

  /* ---------- คิวส่งข้อมูล (ส่งไม่สำเร็จจะลองใหม่ครั้งถัดไป) ---------- */
  let busy = false;
  const push = r => { const q = ls.get(Q, []); q.push(r); ls.set(Q, q.slice(-60)) };
  const flush = async () => {
    if (busy || !CFG.url || !/^https:\/\//.test(CFG.url)) return;
    const q = ls.get(Q, []);
    if (!q.length) return;
    busy = true;
    const batch = q.slice(0, 20);
    try {
      const r = await fetch(CFG.url, {
        method: 'POST', body: JSON.stringify({ batch }),
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, keepalive: true
      });
      const j = await r.json().catch(() => null);
      if (j && j.ok) { const now = ls.get(Q, []); ls.set(Q, now.slice(batch.length)); busy = false; if (now.length > batch.length) flush(); return }
    } catch (e) { }
    busy = false;
  };
  const logVisit = p => {
    /* จำแบบต่ออายุ: เครื่องที่ใช้งานสม่ำเสมอ (เช่น จอแสดงผลในห้องประชุม) จะไม่ถูกถามซ้ำ นับ N วันจากการเข้าครั้งล่าสุด */
    if (Date.now() - (p.at || 0) > 864e5) { p.at = Date.now(); ls.set(K, p) }
    const d = ls.get(DAYK, {});
    if (d[PAGE] === today()) return;
    d[PAGE] = today(); ls.set(DAYK, d);
    push(rec(p, 'visit'));
  };

  /* ---------- ตัวเลือก ---------- */
  const DIST = ['เมืองหนองบัวลำภู', 'นากลาง', 'โนนสัง', 'ศรีบุญเรือง', 'สุวรรณคูหา', 'นาวัง'];
  const PROV = ['กรุงเทพมหานคร', 'กระบี่', 'กาญจนบุรี', 'กาฬสินธุ์', 'กำแพงเพชร', 'ขอนแก่น', 'จันทบุรี', 'ฉะเชิงเทรา', 'ชลบุรี', 'ชัยนาท', 'ชัยภูมิ', 'ชุมพร', 'เชียงราย', 'เชียงใหม่', 'ตรัง', 'ตราด', 'ตาก', 'นครนายก', 'นครปฐม', 'นครพนม', 'นครราชสีมา', 'นครศรีธรรมราช', 'นครสวรรค์', 'นนทบุรี', 'นราธิวาส', 'น่าน', 'บึงกาฬ', 'บุรีรัมย์', 'ปทุมธานี', 'ประจวบคีรีขันธ์', 'ปราจีนบุรี', 'ปัตตานี', 'พระนครศรีอยุธยา', 'พะเยา', 'พังงา', 'พัทลุง', 'พิจิตร', 'พิษณุโลก', 'เพชรบุรี', 'เพชรบูรณ์', 'แพร่', 'ภูเก็ต', 'มหาสารคาม', 'มุกดาหาร', 'แม่ฮ่องสอน', 'ยโสธร', 'ยะลา', 'ร้อยเอ็ด', 'ระนอง', 'ระยอง', 'ราชบุรี', 'ลพบุรี', 'ลำปาง', 'ลำพูน', 'เลย', 'ศรีสะเกษ', 'สกลนคร', 'สงขลา', 'สตูล', 'สมุทรปราการ', 'สมุทรสงคราม', 'สมุทรสาคร', 'สระแก้ว', 'สระบุรี', 'สิงห์บุรี', 'สุโขทัย', 'สุพรรณบุรี', 'สุราษฎร์ธานี', 'สุรินทร์', 'หนองคาย', 'อ่างทอง', 'อำนาจเจริญ', 'อุดรธานี', 'อุตรดิตถ์', 'อุทัยธานี', 'อุบลราชธานี'];
  const TYPES = {
    in: [['gov', 'ส่วนราชการ / หน่วยงานของรัฐในจังหวัด'], ['dist', 'อำเภอ'], ['lao', 'องค์กรปกครองส่วนท้องถิ่น'], ['edu', 'สถานศึกษา'], ['biz', 'ภาคเอกชน / ธุรกิจ'], ['pub', 'ประชาชนทั่วไป']],
    out: [['gov', 'ส่วนราชการ / กรม / กระทรวง'], ['lao', 'องค์กรปกครองส่วนท้องถิ่น'], ['edu', 'สถานศึกษา / สถาบันวิจัย'], ['biz', 'ภาคเอกชน / ธุรกิจ'], ['pub', 'ประชาชนทั่วไป']]
  };
  const PURP = ['ตรวจ / ติดตามข้อมูลของหน่วยงาน', 'ใช้ข้อมูลประกอบงาน / รายงาน', 'ผู้บริหารติดตามภาพรวม', 'ศึกษา / วิจัย', 'อื่น ๆ'];
  const PH = {
    pub: 'เช่น นักศึกษา / เกษตรกร / ผู้ประกอบการ / ผู้สนใจทั่วไป', gov: 'เช่น สำนักงานเกษตรจังหวัดหนองบัวลำภู', dist: 'เลือกอำเภอ', lao: 'เช่น เทศบาลตำบล… / อบต.…',
    edu: 'เช่น โรงเรียน… / มหาวิทยาลัย…', biz: 'ชื่อบริษัท / ร้าน / องค์กร'
  };
  const govOrgs = () => {
    const out = new Set();
    try { /* รายชื่อหน่วยงานจากบัญชีข้อมูลจังหวัด (มีเมื่อแดชบอร์ดโหลดเสร็จ) */
      const st = (typeof S !== 'undefined' && S.store && S.store.prov && S.store.prov.orgs) || [];
      st.forEach(o => o && o.title && out.add(norm(o.title)));
      if (!out.size && typeof S !== 'undefined' && S.byOrg) Object.values(S.byOrg).forEach(o => o.lvl === 'prov' && o.title && out.add(norm(o.title)));
    } catch (e) { }
    return [...out].sort((a, b) => a.localeCompare(b, 'th'));
  };

  /* ---------- แบบฟอร์ม ---------- */
  const CSS = `
.vg{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:max(18px,env(safe-area-inset-top)) 14px 24px;background:rgba(4,12,30,.55);backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2);font-family:Sarabun,'Noto Sans Thai',system-ui,sans-serif;animation:vgIn .35s ease}
.vg.out{animation:vgOut .3s ease forwards}
@keyframes vgIn{from{opacity:0}}@keyframes vgOut{to{opacity:0}}
.vg *{box-sizing:border-box}
.vg [hidden]{display:none!important}
.vg button:focus-visible{outline:3px solid rgba(20,184,166,.55);outline-offset:2px}
.vg-big:focus:not(:focus-visible){outline:none}
.vg-c{position:relative;width:100%;max-width:600px;margin:auto 0;background:#fff;color:#0f1b33;border-radius:26px;box-shadow:0 40px 90px -30px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.4);overflow:hidden;animation:vgUp .45s cubic-bezier(.2,.8,.2,1)}
@keyframes vgUp{from{transform:translateY(18px) scale(.98);opacity:0}}
.vg-h{position:relative;display:flex;gap:14px;align-items:center;padding:22px 24px 20px;color:#fff;background:#07203a url(assets/dashboard/backgrounds/promo-guide.webp) right center/cover no-repeat}
.vg-h::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,22,44,.95) 30%,rgba(5,22,44,.55))}
.vg-h>*{position:relative}
.vg-h img{width:58px;height:58px;flex:none;filter:drop-shadow(0 6px 12px rgba(0,0,0,.4))}
.vg-h small{display:block;font:500 12px Kanit,sans-serif;letter-spacing:.03em;color:#7dd3fc}
.vg-h h2{margin:2px 0 3px;font:600 23px/1.25 Kanit,sans-serif;color:#fff}
.vg-h p{margin:0;font-size:14.5px;color:rgba(255,255,255,.85)}
.vg-b{padding:18px 24px 22px}
.vg-s{margin-bottom:16px;animation:vgUp .35s ease}
.vg-s[hidden]{display:none}
.vg-q{display:flex;align-items:center;gap:9px;margin:0 0 10px;font:600 16px Kanit,sans-serif;color:#0f1b33}
.vg-q i{width:26px;height:26px;flex:none;border-radius:50%;display:grid;place-items:center;font:600 13px Kanit,sans-serif;font-style:normal;color:#fff;background:linear-gradient(135deg,#14b8a6,#0ea5e9)}
.vg-q.ok i{background:#10b981}
.vg-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.vg-big{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;min-height:96px;padding:14px 16px;border-radius:18px;border:2px solid #e2e8f0;background:#f8fafc;color:#0f1b33;cursor:pointer;font:inherit;transition:.18s}
.vg-big span{font-size:24px;line-height:1}
.vg-big b{font:600 16px Kanit,sans-serif}
.vg-big small{font-size:13px;color:#64748b;line-height:1.35}
.vg-big:hover{border-color:#5eead4}
.vg-big.on{border-color:#14b8a6;background:linear-gradient(135deg,#ecfeff,#f0fdfa);box-shadow:0 10px 22px -14px #14b8a6}
.vg-ch{display:flex;flex-wrap:wrap;gap:8px}
.vg-ch button{min-height:42px;padding:8px 14px;border-radius:99px;border:1.5px solid #e2e8f0;background:#fff;color:#334155;font:500 14.5px Kanit,sans-serif;cursor:pointer;transition:.15s}
.vg-ch button:hover{border-color:#5eead4}
.vg-ch button.on{border-color:#14b8a6;background:#14b8a6;color:#fff}
.vg-f{display:grid;gap:10px;margin-top:10px}
.vg-f label{display:grid;gap:4px;font:500 13.5px Kanit,sans-serif;color:#475569}
.vg input,.vg select{width:100%;min-height:48px;padding:10px 14px;border-radius:14px;border:1.5px solid #cbd5e1;background:#fff;color:#0f1b33;font:16px Sarabun,system-ui,sans-serif;outline:none}
.vg input:focus,.vg select:focus{border-color:#14b8a6;box-shadow:0 0 0 4px rgba(20,184,166,.15)}
.vg-hint{font-size:12.5px;color:#94a3b8}
.vg-s.bad .vg-q{color:#e11d48}.vg-s.bad .vg-q i{background:#e11d48}
.vg-s.bad{animation:vgShake .4s}
@keyframes vgShake{20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
.vg input.bad,.vg select.bad{border-color:#e11d48;box-shadow:0 0 0 4px rgba(225,29,72,.12)}
.vg-err{margin:10px 0 0;padding:10px 14px;border-radius:12px;background:#fff1f2;border:1px solid #fecdd3;color:#be123c;font:500 14px Kanit,sans-serif}
.vg-req{color:#e11d48;font-style:normal;margin-left:2px}
.vg-go{width:100%;min-height:54px;margin-top:4px;border:0;border-radius:16px;font:600 17px Kanit,sans-serif;color:#fff;background:linear-gradient(135deg,#14b8a6,#0ea5e9);box-shadow:0 14px 28px -14px rgba(14,165,233,.9);cursor:pointer;transition:.2s}
.vg-go.off{background:#cbd5e1;box-shadow:none}
.vg-go:not(.off):hover{transform:translateY(-1px)}
.vg-pv{display:flex;gap:8px;margin:12px 0 0;font-size:12.5px;line-height:1.5;color:#64748b}
.vg-x{position:absolute;top:12px;right:12px;z-index:2;width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:16px;cursor:pointer}
@media (max-width:520px){.vg{padding:10px 8px 18px}.vg-h{padding:18px}.vg-h img{width:46px;height:46px}.vg-h h2{font-size:20px}.vg-b{padding:16px 16px 18px}.vg-2{grid-template-columns:1fr}.vg-big{min-height:0;flex-direction:row;align-items:center;gap:12px}.vg-big small{display:none}}
@media (hover:none){.vg-go:not(.off):hover{transform:none}}
@media (prefers-reduced-motion:reduce){.vg,.vg-c,.vg-s{animation:none}}`;

  let EL = null, INERT = [];
  const close = () => {
    if (!EL) return;
    const el = EL; EL = null;
    el.classList.add('out');
    INERT.forEach(n => { n.inert = false; n.removeAttribute('aria-hidden') }); INERT = [];
    document.documentElement.style.overflow = '';
    setTimeout(() => el.remove(), 320);
  };

  const showGate = (edit) => {
    if (EL) return;
    if (!document.getElementById('vgCss')) { const st = document.createElement('style'); st.id = 'vgCss'; st.textContent = CSS; document.head.appendChild(st) }
    const old = ls.get(K, null) || {};
    const st = { scope: edit ? old.scope : '', prov: edit ? old.prov || '' : '', type: edit ? old.type : '', tk: '', org: edit ? old.org || '' : '', purpose: edit ? old.purpose : '', po: edit ? old.po || '' : '' };
    const el = document.createElement('div');
    el.className = 'vg';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'vgT');
    el.innerHTML = `<div class="vg-c">
 ${edit ? '<button class="vg-x" type="button" aria-label="ปิด">✕</button>' : ''}
 <div class="vg-h"><img src="assets/dashboard/icons/app-192.png" alt=""><div><small>ศูนย์ตรวจสถานะข้อมูล GD Catalog · จ.หนองบัวลำภู</small><h2 id="vgT">${edit ? 'แก้ไขข้อมูลผู้เข้าชม' : 'ยินดีต้อนรับ'}</h2><p>กรุณากรอกให้ครบ 3 ข้อก่อนเข้าชม ใช้เวลาไม่ถึง 10 วินาที</p></div></div>
 <form class="vg-b" novalidate>
  <div class="vg-s" data-s="1"><p class="vg-q"><i>1</i>หน่วยงานของท่านอยู่ในจังหวัดหนองบัวลำภูหรือไม่</p>
   <div class="vg-2">
    <button type="button" class="vg-big" data-scope="in"><span>🏠</span><b>อยู่ในจังหวัดหนองบัวลำภู</b><small>ส่วนราชการ อำเภอ ท้องถิ่น สถานศึกษา เอกชน</small></button>
    <button type="button" class="vg-big" data-scope="out"><span>🗺️</span><b>ต่างจังหวัด / ส่วนกลาง</b><small>หน่วยงานนอกพื้นที่ กรม กระทรวง</small></button>
   </div></div>
  <div class="vg-s" data-s="2" hidden><p class="vg-q"><i>2</i>หน่วยงานของท่าน</p>
   <div class="vg-f vg-pr" hidden><label><span>จังหวัด<i class="vg-req">*</i></span><select id="vgP"><option value="">— เลือกจังหวัด —</option>${PROV.map(p => `<option>${p}</option>`).join('')}</select></label></div>
   <div class="vg-ch" id="vgTy" style="margin-top:10px"></div>
   <div class="vg-f vg-or" hidden><label><span><span id="vgOl">ชื่อหน่วยงาน</span><i class="vg-req">*</i></span><input id="vgO" list="vgL" maxlength="150" autocomplete="organization" enterkeyhint="next"></label><datalist id="vgL"></datalist><span class="vg-hint" id="vgOh"></span></div>
  </div>
  <div class="vg-s" data-s="3" hidden><p class="vg-q"><i>3</i>เข้ามาเพื่อ</p><div class="vg-ch" id="vgPu">${PURP.map(p => `<button type="button" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>
   <div class="vg-f vg-po" hidden><label><span>โปรดระบุวัตถุประสงค์<i class="vg-req">*</i></span><input id="vgPo" maxlength="80" placeholder="เช่น เตรียมข้อมูลประชุม…"></label></div></div>
  <div class="vg-err" hidden></div>
  <button class="vg-go off" type="submit" aria-disabled="true">เข้าสู่แดชบอร์ด →</button>
  <p class="vg-pv"><span>🔒</span><span>เก็บเฉพาะชื่อหน่วยงานและวัตถุประสงค์ เพื่อจัดทำสถิติและปรับปรุงการให้บริการ ไม่เก็บชื่อหรือข้อมูลส่วนบุคคล · เครื่องนี้จะจำไว้ ${Math.round(+CFG.days || 180)} วัน ไม่ต้องกรอกซ้ำ</span></p>
 </form></div>`;
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
    const step = n => { const s = $(`[data-s="${n}"]`); if (s.hidden) { s.hidden = false; setTimeout(() => s.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60) } };
    const tk = () => (TYPES[st.scope] || []).find(t => t[1] === st.type);
    const orgOk = () => { const o = norm(st.org); return o.length >= 3 && /[ก-๙a-z]/i.test(o) && !/^(.)\1+$/.test(o.replace(/\s/g, '')) };
    const missing = () => {
      const m = [];
      if (!st.scope) m.push([1, 'เลือกว่าอยู่ในจังหวัดหรือต่างจังหวัด']);
      else {
        if (st.scope === 'out' && !st.prov) m.push([2, 'เลือกจังหวัด', '#vgP']);
        if (!tk()) m.push([2, 'เลือกประเภทหน่วยงาน']);
        else if (!orgOk()) m.push([2, tk()[0] === 'pub' ? 'ระบุสถานะของท่าน' : tk()[0] === 'dist' ? 'ระบุอำเภอ' : 'ระบุชื่อหน่วยงาน (อย่างน้อย 3 ตัวอักษร)', '#vgO']);
      }
      if (!st.purpose) m.push([3, 'เลือกวัตถุประสงค์']);
      else if (st.purpose === 'อื่น ๆ' && norm(st.po).length < 3) m.push([3, 'ระบุวัตถุประสงค์', '#vgPo']);
      return m;
    };
    const valid = () => !missing().length;
    const upd = () => {
      $('[data-s="1"] .vg-q').classList.toggle('ok', !!st.scope);
      const m = missing(), has = n => m.some(x => x[0] === n);
      $('[data-s="2"] .vg-q').classList.toggle('ok', !!st.scope && !has(2));
      $('[data-s="3"] .vg-q').classList.toggle('ok', !!st.purpose && !has(3));
      const ok = !m.length, g = $('.vg-go'); g.classList.toggle('off', !ok); g.setAttribute('aria-disabled', ok ? 'false' : 'true');
      if (ok) $('.vg-err').hidden = true;
      $$('.vg-s.bad').forEach(s => { if (!has(+s.dataset.s)) s.classList.remove('bad') });
      $$('.vg input.bad,.vg select.bad').forEach(i => { if (!m.some(x => x[2] === '#' + i.id)) i.classList.remove('bad') });
    };
    const fillOrg = () => {
      const t = tk(); const box = $('.vg-or');
      if (!t) { box.hidden = true; return }
      box.hidden = false;
      const inp = $('#vgO');
      inp.placeholder = PH[t[0]] || 'ชื่อหน่วยงาน';
      $('#vgOl').textContent = t[0] === 'dist' ? 'อำเภอ' : t[0] === 'pub' ? 'สถานะของท่าน' : 'ชื่อหน่วยงาน';
      let L = [];
      if (st.scope === 'in' && t[0] === 'gov') L = govOrgs();
      if (st.scope === 'in' && t[0] === 'dist') L = DIST.map(d => 'ที่ว่าการอำเภอ' + d);
      if (st.scope === 'in' && t[0] === 'lao') L = ['องค์การบริหารส่วนจังหวัดหนองบัวลำภู', 'เทศบาลเมืองหนองบัวลำภู'];
      if (t[0] === 'pub') L = ['นักเรียน / นักศึกษา', 'เกษตรกร', 'ผู้ประกอบการ', 'สื่อมวลชน', 'ผู้สนใจทั่วไป'];
      $('#vgL').innerHTML = L.map(x => `<option value="${esc(x)}">`).join('');
      $('#vgOh').textContent = L.length ? 'พิมพ์บางส่วนแล้วเลือกจากรายการ หรือพิมพ์ชื่อเองได้' : '';
    };
    const renderTypes = () => {
      $('#vgTy').innerHTML = (TYPES[st.scope] || []).map(t => `<button type="button" data-t="${esc(t[1])}" class="${t[1] === st.type ? 'on' : ''}">${esc(t[1])}</button>`).join('');
    };
    const setScope = s => {
      if (st.scope !== s) { st.type = ''; if (!edit || old.scope !== s) st.org = '' }
      st.scope = s;
      $$('[data-scope]').forEach(b => b.classList.toggle('on', b.dataset.scope === s));
      $('.vg-pr').hidden = s !== 'out';
      renderTypes(); fillOrg(); $('#vgO').value = st.org; step(2); upd();
      if (s === 'out' && !st.prov) setTimeout(() => $('#vgP').focus(), 120);
    };
    $$('[data-scope]').forEach(b => b.addEventListener('click', () => setScope(b.dataset.scope)));
    $('#vgP').addEventListener('change', e => { st.prov = e.target.value; upd() });
    $('#vgTy').addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      st.type = b.dataset.t; renderTypes(); fillOrg(); step(3); upd();
      setTimeout(() => $('#vgO').focus(), 120);
    });
    $('#vgO').addEventListener('input', e => { st.org = e.target.value; upd() });
    $('#vgPo').addEventListener('input', e => { st.po = e.target.value; upd() });
    $('#vgO').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); step(3) } });
    $('#vgPu').addEventListener('click', e => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      st.purpose = b.dataset.p; $$('#vgPu button').forEach(x => x.classList.toggle('on', x === b));
      $('.vg-po').hidden = st.purpose !== 'อื่น ๆ'; if (st.purpose === 'อื่น ๆ') setTimeout(() => $('#vgPo').focus(), 80); upd();
      setTimeout(() => $('.vg-go').scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
    });
    $('form').addEventListener('submit', e => {
      e.preventDefault();
      const m = missing();
      if (m.length) {
        const er = $('.vg-err'); er.hidden = false; er.textContent = 'ยังกรอกไม่ครบ: ' + m.map(x => x[1]).join(' · ');
        m.forEach(x => { const s = $(`[data-s="${x[0]}"]`); s.hidden = false; s.classList.remove('bad'); void s.offsetWidth; s.classList.add('bad'); if (x[2]) $(x[2]).classList.add('bad') });
        const f = m[0]; setTimeout(() => { (f[2] ? $(f[2]) : $(`[data-s="${f[0]}"]`)).scrollIntoView({ block: 'center', behavior: 'smooth' }); f[2] && $(f[2]).focus({ preventScroll: true }) }, 50);
        return;
      }
      let org = norm(st.org);
      if (tk()[0] === 'gov') { const hit = govOrgs().find(x => x.replace(/\s/g, '') === org.replace(/\s/g, '')); if (hit) org = hit }
      const p = { v: 1, vid: old.vid || uid(), scope: st.scope, prov: st.scope === 'in' ? 'หนองบัวลำภู' : st.prov, type: st.type, org, purpose: st.purpose === 'อื่น ๆ' ? 'อื่น ๆ: ' + norm(st.po) : st.purpose, po: norm(st.po), at: Date.now() };
      ls.set(K, p);
      push(rec(p, 'reg'));
      const d = ls.get(DAYK, {}); d[PAGE] = today(); ls.set(DAYK, d);
      close(); flush();
      try { window.dispatchEvent(new CustomEvent('gdhm:visitor', { detail: p })) } catch (x) { }
    });
    if (edit) $('.vg-x').addEventListener('click', close);
    /* กันปุ่มลัดของแดชบอร์ดทำงานขณะกรอก */
    el.addEventListener('keydown', e => { if (e.key === 'Escape' && edit) close(); e.stopPropagation() });
    INERT = [...document.body.children].filter(n => n !== el && !n.inert && n.tagName !== 'SCRIPT');
    INERT.forEach(n => { n.inert = true; n.setAttribute('aria-hidden', 'true') });
    document.body.appendChild(el);
    document.documentElement.style.overflow = 'hidden';
    EL = el;
    if (edit && st.scope) {
      const sc = st.scope; st.scope = ''; const keep = { type: old.type, org: old.org, purpose: old.purpose };
      setScope(sc); if (old.prov && sc === 'out') { st.prov = old.prov; $('#vgP').value = old.prov }
      st.type = keep.type; renderTypes(); fillOrg(); st.org = keep.org || ''; $('#vgO').value = st.org; step(3);
      if (/^อื่น ๆ/.test(keep.purpose || '')) { keep.purpose = 'อื่น ๆ'; $('.vg-po').hidden = false; $('#vgPo').value = st.po }
      st.purpose = keep.purpose; $$('#vgPu button').forEach(x => x.classList.toggle('on', x.dataset.p === st.purpose)); upd();
    } else setTimeout(() => { const b = $('[data-scope]'); b && b.focus({ preventScroll: true }) }, 350);
  };

  /* ---------- ปีลิขสิทธิ์ท้ายหน้า: "© 2569" → "© 2569–ปีปัจจุบัน" อัตโนมัติเมื่อขึ้นปีใหม่ ---------- */
  const BE = new Date(Date.now() + 252e5).getUTCFullYear() + 543;
  if (BE > 2569) {
    const fix = () => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/© ?2569(?![–-]\d)/.test(n.nodeValue)) { n.nodeValue = n.nodeValue.replace(/© ?2569(?![–-]\d)/g, '© 2569–' + BE); n.parentNode && n.parentNode.setAttribute && n.parentNode.setAttribute('data-noy', '') } };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fix) : fix();
  }

  /* ---------- เริ่มทำงาน ---------- */
  window.GDVisitor = { change: () => showGate(true), profile, flush };
  const initial = profile();
  if (GATE && !initial) showGate(false);
  fetch('data/config.json?v=' + Math.floor(Date.now() / 6e4), { cache: 'no-store' })
    .then(r => r.ok ? r.json() : null).catch(() => null)
    .then(c => {
      if (c && c.visitor) Object.assign(CFG, c.visitor);
      const p = profile();
      if (CFG.on === false) { if (EL && !p) close(); if (p) logVisit(p); flush(); return }
      if (GATE && !p && !EL) showGate(false);
      if (p) logVisit(p);
      flush();
    });
  addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flush() });
})();
