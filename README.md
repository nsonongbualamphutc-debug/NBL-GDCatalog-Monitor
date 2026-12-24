# NBL GD Catalog Monitor

เว็บตรวจสถานะข้อมูล GD Catalog จังหวัดหนองบัวลำภู (GitHub Pages) พร้อมระบบเก็บข้อมูลอัตโนมัติผ่าน GitHub Actions

## โครงสร้างไฟล์

```text
index.html            แดชบอร์ดหลัก (มีบล็อก CORE = เกณฑ์ตรวจกลางที่ไฟล์อื่นอ่านไปใช้)
guide.html            คู่มือ
convert.html          ตัวแปลงไฟล์
admin.html            หน้าผู้ดูแล
assets/
  dashboard/          รูปของแดชบอร์ด
    icons/            ไอคอนแอป เมนู และกิจกรรม (app-, nav-, act-)
    cards/            รูปบนการ์ด (kpi-, crit-, issue-)
    backgrounds/      ภาพพื้นหลังและภาพประกอบ
  guide/              รูปและวิดีโอของคู่มือ
  convert/            รูปของตัวแปลงไฟล์
  js/                 สคริปต์ที่หลายหน้าใช้ร่วมกัน (visitor.js, md-rules.js)
  vendor/             ไลบรารีภายนอก (Chart.js, SheetJS)
scripts/
  collect.mjs         สคริปต์เก็บข้อมูลที่ GitHub Actions เรียก
  visitor-apps-script.gs  โค้ด Google Apps Script สำหรับบันทึกผู้เข้าชม
data/                 ข้อมูลที่ระบบสร้างอัตโนมัติ (config.json มาจากหน้าผู้ดูแล)
_archive/             หน้าเวอร์ชันเก่า ไม่ได้ใช้งาน
```

## ห้ามย้ายหรือเปลี่ยนชื่อ

- ไฟล์ `.html` ทั้ง 4 ที่โฟลเดอร์หลัก: เป็นลิงก์สาธารณะ และ `index.html` ถูกอ่านโดยไฟล์อื่น
- `data/`, `scripts/collect.mjs`, `.github/workflows/collect.yml`: ระบบอัตโนมัติและหน้าผู้ดูแลอ้างชื่อเหล่านี้โดยตรง

path รูปใน `assets/js/visitor.js` นับจากหน้า HTML ที่เรียกใช้ ไม่ใช่จากตำแหน่งของไฟล์ JS
