# GatewayMap

เว็บแผนที่และฐานข้อมูลสาธารณะสำหรับ **สถานีเชื่อมโยงโครงข่ายอื่นในกิจการวิทยุสมัครเล่น (Amateur Radio Gateway Stations)** โดยใช้ Google Sheet เป็นแหล่งข้อมูลหลัก (Read-only) ผ่าน Google Sheets API v4 (Service Account) พร้อมระบบ Cache ฝั่ง Server

ดูนิยามคำศัพท์โดเมนได้ที่ [GLOSSARY.md](./GLOSSARY.md) และการตัดสินใจสถาปัตยกรรมที่ [docs/adr/0001-google-sheets-as-read-only-source.md](./docs/adr/0001-google-sheets-as-read-only-source.md)

## ฟีเจอร์หลัก
- **Map-First Interactive Map (MapLibre GL)**: แผนที่ฟรี (Carto Light/Dark, Satellite, OpenStreetMap), แยกสีหมุดตาม Linked Network และ Marker Clustering
- **Detail Drawer & Field UX**: คัดลอกความถี่/CTCSS Tone ใน 1 คลิก, เปิดนำทาง Google Maps, ปุ่ม **ใกล้ฉัน (Near Me)** เรียงตามระยะทาง GPS, รองรับ Light/Dark Mode และ Shareable URL (`?station=E25BA`)
- **Validation & Resilience**: กรองเฉพาะ 13 คอลัมน์ Public Allowlist, แยก `Mode` เป็น Signal Mode + Linked Network, Fallback พิกัดจาก Maidenhead Grid Locator และตรวจจับพิกัดที่ห่างจาก Grid Locator เกิน 100 กม.
- **Secondary Views**: โหมดตาราง (Table View), สรุปภาพรวม (Summary Charts) และ Export CSV ตามตัวกรองปัจจุบัน

## การเริ่มต้นใช้งานในเครื่อง (Local Development)

```bash
npm install
npm run dev
```

เปิด `http://localhost:3000` (หากยังไม่ได้ตั้งค่า `GOOGLE_SHEET_ID` ระบบจะแสดงข้อมูลตัวอย่างในตัวโดยอัตโนมัติ)

## การเชื่อมต่อกับ Google Sheet จริง (Service Account)

1. ไปที่ [Google Cloud Console](https://console.cloud.google.com/) → เปิดใช้งาน **Google Sheets API**
2. สร้าง **Service Account** และดาวน์โหลดไฟล์คีย์ JSON
3. เปิด Google Sheet ของคุณ → กด **Share** → เพิ่มอีเมลของ Service Account (`...@...iam.gserviceaccount.com`) ด้วยสิทธิ์ **Viewer (Read-only)**
4. คัดลอก `.env.example` เป็น `.env.local` แล้วกรอกค่า:
   - `GOOGLE_SHEET_ID`: รหัสจาก URL ของ Sheet
   - `GOOGLE_SHEET_RANGE`: ชื่อแท็บและช่วงคอลัมน์ เช่น `Sheet1!A:O`
   - `GOOGLE_SERVICE_ACCOUNT_JSON` (หรือแยกเป็น `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`)
   - `REVALIDATE_SECRET`: รหัสลับสำหรับสั่งอัปเดต Cache ทันทีผ่าน `POST /api/revalidate?secret=...`

## คำสั่งทดสอบและ Build

```bash
npm run typecheck
npm test
npm run build
```

## การ Deploy ด้วย Docker / Coolify

โปรเจกต์รองรับ `output: "standalone"` พร้อม `Dockerfile` ในตัว สามารถนำไป Deploy บน Coolify หรือ Docker host ได้ทันทีโดยกำหนด Environment Variables ตาม `.env.example`
