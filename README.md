# BanMeaw Money

แอปการเงินและสต็อกของใช้ในบ้าน ภาษาไทย รองรับมือถือ

- รายรับรายจ่ายแยกตามเดือน และหนี้ส่วนตัวที่ต้องจ่ายเดือนถัดไป
- บ้านที่มีสมาชิกหลายคน เชิญผ่านรหัสที่หมดอายุภายใน 3 วัน
- หนี้ร่วม เลือกสมาชิก หารเท่ากันหรือระบุยอด พร้อมสถานะจ่ายรายคน
- ลูกหนี้ส่วนตัว กำหนดคืนและบันทึกวันที่รับคืน
- ระบุชื่อบัตรที่เกิดหนี้ เช่น KTC เลขท้าย 1234 ทั้งหนี้ส่วนตัวและหนี้ร่วม โดยไม่ต้องกรอกเลขบัตรเต็ม
- ภาระหนี้สินแบบชำระครั้งเดียว ผ่อนตามจำนวนงวด และต่อเนื่องรายเดือน พร้อมตั้งวันครบกำหนดของแต่ละบัตร
- สต็อกบ้านร่วมกัน ค้นหาชื่อหรือบาร์โค้ด พร้อมเกณฑ์เตือนใกล้หมด

## ใช้งาน

สร้างบ้านใน “บ้านของเรา” แล้วส่งรหัสเชิญให้สมาชิก สมาชิกต้องมีสิทธิ์เข้า Site นี้ด้วย
ดูและเพิ่มบิลที่ต้องหารใน “หนี้ร่วม / ลูกหนี้” โดยเดือนเริ่มต้นเป็นเดือนหน้า
การบันทึกจ่ายหนี้ร่วมหรือรับคืนจากลูกหนี้ไม่สร้างรายการเงินเข้าออกอัตโนมัติ

## พัฒนา

ใช้ Node.js 24 ขึ้นไป รัน `npm ci` และ `npm run dev` เพื่อเปิด http://127.0.0.1:3000
หากไม่ตั้ง DATABASE_URL จะใช้ฐาน SQLite ชั่วคราว ข้อมูลถูกล้างเมื่อปิดเซิร์ฟเวอร์
หากใช้ PostgreSQL ให้คัดลอก `.env.example` เป็น `.env` แล้วตั้ง DATABASE_URL
อย่า commit ค่าเชื่อมต่อจริง: `.env` ถูก ignore และค่าบน Sites เป็น secret
Preview ใช้ผู้ใช้จำลอง `local-preview` สำหรับพัฒนาเท่านั้น

## ฐานข้อมูลและ deploy

PostgreSQL schema อยู่ใน `postgres/0001_init.sql` ใช้ namespace `banmeaw` เพื่อแยกจากแอปอื่น
SQL นี้ใช้ครั้งแรกเท่านั้น การเปลี่ยน schema ต่อไปต้องเพิ่ม migration ใหม่
หลังตั้งต้น ให้รัน `postgres/0002_debt_cards.sql` เพื่อเพิ่มช่องบัตรก่อน deploy โค้ดที่ใช้ช่องนี้ รายการเก่าเริ่มต้นเป็นชื่อบัตรว่าง
จากนั้นรัน `postgres/0003_payment_schedules.sql` เพื่อรองรับบัตรและตารางชำระก่อน deploy โค้ดส่วนนี้
ตารางเก่าของ D1 และ migration history ยังคงอยู่เพื่อรองรับโค้ดเดิม
บน Sites กำหนด DATABASE_URL เป็น runtime secret แล้ว build ด้วย `npm run build`
ไฟล์ deploy เป็น Cloudflare Worker ที่ `dist/server/index.js`
บน Cloudflare ใช้ Neon Managed Auth และตรวจลายเซ็น JWT ทุก API โดยไม่เชื่อ header ผู้ใช้จากภายนอก
หาก deploy กลับบน Sites ต้องตั้ง `AUTH_PROVIDER=sites` อย่างชัดเจนเพื่อใช้ตัวตนจาก Sites gateway

## Cloudflare และ Google sign-in

เว็บ: https://banmeawhome.sasikan-esm.workers.dev

`wrangler.jsonc` กำหนด Worker `banmeawhome` และ Auth URL ของ branch production ไว้แล้ว
ตั้ง `DATABASE_URL` เป็น Cloudflare secret ด้วย `npx wrangler secret put DATABASE_URL`
Deploy ด้วย `npm run deploy` โดย Wrangler จะ build อัตโนมัติ
สำหรับ Git integration ให้ตั้ง Build command เป็น `npm run build` และ Deploy command เป็น `npx wrangler deploy`
มี `prepare` script เพื่อสร้าง build หลังติดตั้ง dependencies ใน CI ด้วย
ไม่มีรหัสฐานข้อมูลอยู่ใน Git

เมื่อเปิดเว็บ กดเข้าสู่ระบบด้วย Google ครั้งแรกจะสร้างบัญชีอัตโนมัติ
ข้อมูลส่วนตัวผูกกับบัญชี Neon และแยกจากตัวตน ChatGPT เดิม ไม่มีการเชื่อมบัญชีด้วยอีเมลอัตโนมัติ
หากต้องการย้ายบ้านของบัญชี ChatGPT เดิม ต้องยืนยันเจ้าของทั้งสองบัญชีก่อนย้าย

ขณะนี้ Google provider ใช้ shared credentials ของ Neon สำหรับทดสอบ
ก่อนเปิดใช้งานจริง ให้ใช้ Google OAuth Client ของ BanMeaw เอง:

1. สร้าง OAuth Client แบบ Web application ใน Google Cloud Console
2. เพิ่ม Authorized JavaScript origin: `https://banmeawhome.sasikan-esm.workers.dev`
3. เพิ่ม Authorized redirect URI:
   `https://ep-shy-violet-bio8i2f5.neonauth.c-5.ap-southeast-1.aws.neon.tech/neondb/auth/callback/google`
4. ตั้ง Client ID และ Client Secret ที่ Neon → BanMeawHome → production → Auth → Google
5. หากแอป Google ยังอยู่ใน Testing ต้องเพิ่มบัญชีที่อนุญาตใน Test users

คำแนะนำจาก Neon: https://neon.com/docs/auth/guides/setup-oauth
การเปลี่ยน Google credentials ไม่ต้องแก้โค้ดหรือ deploy ใหม่

## ตารางชำระหนี้

ในหน้าภาระหนี้สิน เปิด “การตั้งค่าบัตรและรายการรายเดือน” เพื่อเพิ่มชื่อบัตรและวันครบกำหนด 1–31
เดือนที่ไม่มีวันที่กำหนดจะใช้วันสุดท้ายของเดือน โดยเดือนถัดไปกลับไปใช้วันที่เดิม
เพิ่มหนี้โดยเลือกชำระครั้งเดียว ผ่อนเป็นงวด (2–120 งวด) หรือต่อเนื่องรายเดือน
จำนวนเงินของหนี้ผ่อนเป็นยอดต่องวด รวมดอกเบี้ยและค่าธรรมเนียมที่ผู้ใช้ระบุแล้ว ระบบไม่คำนวณดอกเบี้ยเพิ่ม
หนี้รายเดือนสร้างรายการของเดือนที่เปิดดูและรายการย้อนหลังถึงเดือนปัจจุบัน ไม่ต้องใช้ cron
การแก้ไขรายการมีผลเฉพาะงวดนั้น การแก้ไขบัตรมีผลกับรายการใหม่และไม่เปลี่ยนตารางเดิม
ยุติรายเดือนจะยกเลิกรายการที่ยังไม่ชำระตั้งแต่เดือนถัดไป โดยรักษาประวัติการชำระและรายการเดือนปัจจุบัน
รายการที่ยกเลิกเก็บสถานะไว้เพื่อไม่ให้ระบบสร้างซ้ำเมื่อเปิดเดือนเดิม

## ตรวจสอบระบบ

`node scripts/test-schedules.mjs` รับ URL ของ branch ทดสอบผ่าน stdin เช่นเดียวกับ test-postgres
ตรวจวันครบกำหนด ปีอธิกสุรทิน การผ่อนแต่ละงวด การสร้างรายเดือนซ้ำ การยกเลิก และสิทธิ์ของเจ้าของบัญชี

`npm run test:auth` ตรวจ JWT ลายเซ็น อายุ issuer และการปฏิเสธ identity header ปลอม

`node scripts/test-postgres.mjs` รับ JSON `{ "url": "..." }` ผ่าน stdin ที่ซ่อนการพิมพ์
ใช้ฐานหรือ branch ทดสอบเท่านั้น: สคริปต์สร้างข้อมูลจำลองและเก็บไว้ให้ตรวจสอบ
ครอบคลุมบ้าน 3 คน หนี้ร่วม ยอดหาร สิทธิ์เข้าถึง ลูกหนี้ รายรับรายจ่าย หนี้ส่วนตัว และสต็อก
