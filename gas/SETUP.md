# วิธีเชื่อมต่อ Google Sheets + Google Drive (ประมาณ 3 นาที)

1. สร้าง **Google Sheets** ไฟล์ใหม่ (ตั้งชื่ออะไรก็ได้ เช่น `FundingProjects`)
2. กดเมนู **ส่วนขยาย (Extensions) → Apps Script**
3. ลบโค้ดเดิมทั้งหมด แล้วคัดลอกโค้ดทั้งหมดจากไฟล์ `gas/Code.gs` มาวาง
   * แก้บรรทัด `const ADMIN_PIN = '1234';` เป็นรหัส PIN ที่คุณต้องการใช้เข้าหน้า Admin
   * กดบันทึก (Save)
4. กดปุ่ม **ทำให้ใช้งานได้ (Deploy) → การทำให้ใช้งานได้รายการใหม่ (New deployment)**
   * เลือกประเภท: **เว็บแอป (Web app)**
   * ดำเนินการในฐานะ (Execute as): **ฉัน (Me)**
   * ผู้ที่มีสิทธิ์เข้าถึง (Who has access): **ทุกคน (Anyone)**
   * กด **ทำให้ใช้งานได้ (Deploy)** และกดอนุญาตสิทธิ์ Google Sheets / Google Drive
5. คัดลอก **Web app URL** (`https://script.google.com/macros/s/.../exec`) มาวางใส่ในไฟล์ `config.js`:
   ```js
   window.APP_CONFIG = {
     GAS_API_URL: 'https://script.google.com/macros/s/xxxxx/exec',
   };
   ```

เสร็จแล้ว! เปิด `admin.html` ใส่ PIN เพื่ออัปโหลดรูป Artwork (จะถูกเก็บใน Google Drive โฟลเดอร์ `FundingWeb_Artworks` อัตโนมัติ) และบันทึกยอดลง Google Sheets ได้เลยครับ
