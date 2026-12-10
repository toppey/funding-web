/**
 * ตั้งค่าการเชื่อมต่อ Google Sheets (ผ่าน Google Apps Script Web App)
 *
 * - ถ้าเว้นว่าง '' : ระบบจะทำงานแบบทดสอบในเครื่อง (localStorage)
 * - ถ้าใส่ URL ของ Web App จาก Apps Script : ระบบจะดึงและบันทึกข้อมูลลง Google Sheets + เก็บรูปใน Google Drive จริง
 */
window.APP_CONFIG = {
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbx7U5aHKpMFD3oMUBFsWOCvit-3q5jCa2AtS4I8SsVBwsZSGMSdjBHbYII6gUNd7kkX/exec',
};
