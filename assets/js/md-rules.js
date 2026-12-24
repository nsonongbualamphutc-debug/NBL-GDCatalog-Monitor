/* สร้างอัตโนมัติจาก index.html (build.py) — กติกาตรวจ Metadata ตามมาตรฐาน สพร. · อย่าแก้ไฟล์นี้โดยตรง */
(function(){/* ===== Metadata ตามมาตรฐาน สพร. (มสพร. 1-2566) และแบบฟอร์มจริงของ GD Catalog =====
   ส่วนหลัก 15 รายการ = ช่องบังคับ (required) ในแบบฟอร์ม Catalog 14 ช่อง + เงื่อนไขในการเข้าถึงข้อมูล (ข้อ 15 ของมาตรฐาน) */
const MDF=[['data_type','ประเภทชุดข้อมูล'],['title','ชื่อชุดข้อมูล'],['organization','องค์กร'],['maintainer','ชื่อฝ่ายงานสำหรับติดต่อ'],['maintainer_email','อีเมลสำหรับติดต่อ'],
  ['tags','คำสำคัญ'],['notes','รายละเอียด (Description)'],['objective','วัตถุประสงค์'],['update_frequency_unit','ความถี่ของการปรับปรุงข้อมูล'],['geo_coverage','ขอบเขตเชิงภูมิศาสตร์'],
  ['data_source','แหล่งที่มา'],['data_format','รูปแบบการเก็บข้อมูล'],['data_category','หมวดหมู่ข้อมูลตามธรรมาภิบาลข้อมูลภาครัฐ'],['license_id','สัญญาอนุญาต (License)'],['accessible_condition','เงื่อนไขในการเข้าถึงข้อมูล'],
  ['dict','พจนานุกรมข้อมูล (Data Dictionary)']];
const MDS=MDF.filter(x=>x[0]!=='dict');/* คะแนน Metadata = ส่วนหลัก 15 รายการ (Data Dictionary วัดแยก) */
const MDST=[['first_year_of_data','ปีข้อมูลที่เริ่มต้นจัดทำ'],['last_year_of_data','ปีข้อมูลล่าสุดที่เผยแพร่'],['unit_of_measure','หน่วยวัด'],['disaggregate','การจัดจำแนก'],['unit_of_multiplier','หน่วยตัวคูณ']];/* สำหรับข้อมูลสถิติ (แนะนำ) */
const MDGI=[['geographic_data_set','ชุดข้อมูลภูมิศาสตร์'],['equivalent_scale','มาตราส่วน']];/* สำหรับข้อมูลภูมิสารสนเทศ (แนะนำ) */
const MDO=[['last_updated_date','วันที่ปรับปรุงข้อมูลล่าสุด'],['data_language','ภาษาที่ใช้'],['data_classification','ระดับชั้นข้อมูล']];/* ส่วนเสริม (แนะนำ) */
const MDL=Object.fromEntries([...MDF,...MDST,...MDGI,...MDO]);
const DICT_RE=/data\s*_?dic|datadic|dictionary|พจนานุกรม|คำอธิบาย(?:ชุด)?ข้อมูล|โครงสร้างข้อมูล/i;
const mdV=v=>{if(v==null)return'';if(Array.isArray(v))return v.map(x=>typeof x==='object'?(x&&(x.name||x.display_name||x.title))||'':x).filter(x=>String(x||'').trim()&&!/^(\[\]|ไม่มี)$/.test(String(x).trim())).join(', ');if(typeof v==='object')return v.title||v.name||'';
  const t=String(v).trim();if(/^\[.*\]$/.test(t)){try{return mdV(JSON.parse(t))}catch(e){}}return t};
/* true = กรอกแล้ว · false = ยังไม่กรอก · null = ไม่ทราบ (ไฟล์สรุปรุ่นเก่ายังไม่เก็บช่องนี้ → ไม่นับ) */
function mdHas(p,k,res){if(k==='tags')return (+p.num_tags||0)>0||(Array.isArray(p.tags)&&p.tags.length>0);
  if(k==='dict')return res.some(r=>DICT_RE.test((r.name||'')+' '+(r.description||'')));
  if(k==='organization')return !!(p.organization&&(p.organization.title||p.organization.name));
  if(!(k in p))return null;const t=mdV(p[k]);return t!==''&&!/^(-|null|none)$/i.test(t)} /* “ไม่ทราบ” เป็นตัวเลือกที่แบบฟอร์มอนุญาต → นับว่ากรอกแล้ว แต่แจ้งเป็นข้อสังเกต */
const FQ_NOIVL=/ไม่มีการปรับปรุง|ตามเวลาจริง|ไม่ทราบ|อื่น/;
const FMT_TOK=v=>new Set(String(v||'').toUpperCase().split(/[^A-Z0-9ก-๙]+/).filter(Boolean).flatMap(x=>x==='XLSX'||x==='XLS'?['XLS','XLSX']:x==='TEXT'||x==='TXT'?['TXT','TEXT']:x==='IMAGE'?['JPG','JPEG','PNG','IMAGE']:[x]));
/* ข้อแนะนำคุณภาพ Metadata (นอกเหนือจากช่องบังคับ 15 รายการ) · เป็นคำแนะนำเท่านั้น ไม่นับเป็น “ต้องแก้” และไม่นำไปคิดคะแนน */
function mdQual(p,res){const Q=[],has=k=>k in p,nm=x=>String(x||'').replace(/\s+/g,'').toLowerCase();
  const notes=mdV(p.notes),title=mdV(p.title);
  if(notes&&(nm(notes)===nm(title)||notes.replace(/\s/g,'').length<25))Q.push({k:'notes',r:'desc',lv:1,t:'รายละเอียดสั้นหรือซ้ำกับชื่อชุดข้อมูล',f:'อธิบายว่าข้อมูลคืออะไร เก็บจากไหน ครอบคลุมพื้นที่และช่วงเวลาใด'});
  const mt=mdV(p.maintainer);if(mt&&/^(นาย|นาง|นางสาว|น\.ส\.|ดร\.|ผศ\.|รศ\.|mr\.?|mrs\.?|ms\.?)\s*[ก-๙a-z]/i.test(mt))Q.push({k:'maintainer',r:'person',lv:1,t:'ชื่อผู้ติดต่อเป็นชื่อบุคคล',f:'ใช้ชื่อกลุ่มงาน/ฝ่าย ตามแบบฟอร์ม (“ชื่อฝ่ายงานสำหรับติดต่อ”) ไม่ต้องแก้เมื่อเปลี่ยนผู้รับผิดชอบ'});
  const em=mdV(p.maintainer_email);if(em&&!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(em))Q.push({k:'maintainer_email',r:'email',lv:1,t:'อีเมลสำหรับติดต่อไม่ถูกรูปแบบ',f:'ใส่อีเมลเดียวในรูปแบบ ชื่อ@โดเมน'});
  if(has('geo_coverage')&&/^ไม่มี$/.test(mdV(p.geo_coverage)))Q.push({k:'geo_coverage',r:'geo',lv:1,t:'ขอบเขตเชิงพื้นที่ระบุว่า “ไม่มี”',f:'เลือกระดับพื้นที่ของข้อมูล เช่น จังหวัด หรือ อำเภอ'});
  const fu=mdV(p.update_frequency_unit);if(/^ไม่ทราบ$/.test(fu))Q.push({k:'update_frequency_unit',r:'freq',lv:1,t:'ความถี่การปรับปรุงระบุว่า “ไม่ทราบ”',f:'เลือกความถี่จริง เช่น ปี / ไตรมาส / เดือน เพื่อให้ระบบคำนวณกำหนดปรับปรุงได้'});
  else if(fu&&!FQ_NOIVL.test(fu)&&has('update_frequency_interval')&&!(parseFloat(p.update_frequency_interval)>0))Q.push({k:'update_frequency_unit',r:'ivl',lv:1,t:'ไม่ได้ใส่ค่าความถี่ของการปรับปรุง',f:'ใส่ตัวเลข เช่น 1 (= ทุก 1 '+fu+')'});
  [['license_id','license_id_other','สัญญาอนุญาต'],['update_frequency_unit','update_frequency_unit_other','ความถี่การปรับปรุง'],['geo_coverage','geo_coverage_other','ขอบเขตเชิงพื้นที่'],['data_format','data_format_other','รูปแบบการเก็บข้อมูล']].forEach(([a,b,l])=>{
    if(has(b)&&/อื่น/.test(mdV(p[a]))&&!mdV(p[b]))Q.push({k:a,r:'other',lv:1,t:'เลือก “อื่นๆ” ใน'+l+' แต่ไม่ได้ระบุ',f:'พิมพ์รายละเอียดในช่องที่อยู่ถัดจากตัวเลือก “อื่นๆ”'})});
  const dec=FMT_TOK(mdV(p.data_format)),act=new Set();res.forEach(r=>{const f=String(r.format||'').toUpperCase().trim();if(f&&!/^(HTML|URL|API|WEB|LINK)$/.test(f))FMT_TOK(f).forEach(x=>act.add(x))});
  if(dec.size&&act.size&&![...act].some(x=>dec.has(x))&&!dec.has('DATABASE'))Q.push({k:'data_format',r:'fmt',lv:1,t:'รูปแบบการเก็บข้อมูลไม่ตรงกับไฟล์จริง (ระบุ '+mdV(p.data_format)+' แต่ไฟล์เป็น '+[...act].slice(0,3).join('/')+')',f:'แก้ช่อง “รูปแบบการเก็บข้อมูล” ให้ตรงกับไฟล์ที่แนบ'});
  const dc=mdV(p.data_category);if(dc&&!/สาธารณะ/.test(dc))Q.push({k:'data_category',r:'cat',lv:1,t:'หมวดหมู่ข้อมูลเป็น “'+dc+'” แต่เผยแพร่สาธารณะ',f:'ตรวจสอบหมวดหมู่ตามธรรมาภิบาลข้อมูล ถ้าเปิดเผยได้ควรเป็น “ข้อมูลสาธารณะ”'});
  if(String(p.data_type||'')==='ข้อมูลสถิติ'){const miss=MDST.slice(0,3).filter(([k])=>mdHas(p,k,res)===false).map(x=>x[1]);if(miss.length)Q.push({k:'stat',r:'stat',lv:1,t:'ข้อมูลสถิติยังไม่กรอก: '+miss.join(', '),f:'ช่องสำหรับชุดข้อมูลสถิติ ช่วยให้ระบบตรวจช่วงปีและผู้ใช้เข้าใจหน่วยของตัวเลข'})}
  return Q}
const MDQR={desc:'รายละเอียดสั้น/ซ้ำชื่อ',person:'ผู้ติดต่อเป็นชื่อบุคคล',email:'อีเมลไม่ถูกรูปแบบ',geo:'ขอบเขตพื้นที่ “ไม่มี”',freq:'ความถี่ “ไม่ทราบ”',ivl:'ไม่ใส่ค่าความถี่',other:'เลือก “อื่นๆ” แต่ไม่ระบุ',fmt:'รูปแบบไม่ตรงไฟล์จริง',cat:'หมวดหมู่ไม่ใช่ข้อมูลสาธารณะ',stat:'ช่องข้อมูลสถิติยังว่าง'};

window.GDMD={MDF,MDS,MDST,MDGI,MDO,MDL,mdHas,mdQual,MDQR,mdV};})();
