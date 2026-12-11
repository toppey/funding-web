/**
 * Google Apps Script Backend สำหรับเว็บระดมทุน (Google Sheets + Google Drive)
 * วิธีใช้: เปิด Google Sheets -> ส่วนขยาย (Extensions) -> Apps Script -> วางโค้ดนี้ -> Deploy เป็น Web App
 */

const ADMIN_PIN = '1234'; // <-- เปลี่ยนเป็นรหัส PIN ของคุณเอง
const ARTWORK_FOLDER_NAME = 'FundingWeb_Artworks';

const PROJECTS_SHEET = 'Projects';
const SUPPORTERS_SHEET = 'Supporters';

const PROJECT_HEADERS = [
  'id',
  'title',
  'targetAmount',
  'artworkUrl',
  'promptPayId',
  'accountName',
  'bankName',
  'bankAccountNumber',
  'lineUrl',
  'createdAt',
  'previewImageUrl',
];

const SUPPORTER_HEADERS = ['id', 'projectId', 'name', 'amount', 'time', 'createdAt', 'status'];

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function ensureSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let pSheet = ss.getSheetByName(PROJECTS_SHEET);
  if (!pSheet) {
    pSheet = ss.insertSheet(PROJECTS_SHEET);
    pSheet.appendRow(PROJECT_HEADERS);
    // สร้างโครงการตัวอย่างเริ่มต้น 1 รายการ
    pSheet.appendRow([
      'cubase-pro16',
      'อัพเดทซอฟต์แวร์ Cubase Pro 16',
      3800,
      '',
      "'0812345678",
      'นายสมชาย ตัวอย่าง',
      'ธนาคารกสิกรไทย',
      '',
      '',
      new Date().toISOString(),
      '',
    ]);
  } else if (pSheet.getLastColumn() < PROJECT_HEADERS.length) {
    pSheet.getRange(1, PROJECT_HEADERS.length).setValue('previewImageUrl');
  }

  let sSheet = ss.getSheetByName(SUPPORTERS_SHEET);
  if (!sSheet) {
    sSheet = ss.insertSheet(SUPPORTERS_SHEET);
    sSheet.appendRow(SUPPORTER_HEADERS);
  } else if (sSheet.getLastColumn() < SUPPORTER_HEADERS.length) {
    sSheet.getRange(1, SUPPORTER_HEADERS.length).setValue('status');
  }

  return { pSheet, sSheet };
}

function asTextCell(val) {
  const s = String(val || '').trim();
  return s ? "'" + s : '';
}

function readAllProjects() {
  const { pSheet, sSheet } = ensureSheets();

  const sRows = sSheet.getDataRange().getValues();
  const supportersByProject = {};
  const pendingByProject = {};
  for (let i = 1; i < sRows.length; i++) {
    const r = sRows[i];
    if (!r[0]) continue;
    const projectId = String(r[1]);
    const status = String(r[6] || '').trim().toLowerCase();
    const item = {
      id: String(r[0]),
      name: String(r[2] || ''),
      amount: Number(r[3]) || 0,
      time: String(r[4] || ''),
    };
    if (status === 'pending') {
      if (!pendingByProject[projectId]) pendingByProject[projectId] = [];
      pendingByProject[projectId].push(item);
    } else {
      if (!supportersByProject[projectId]) supportersByProject[projectId] = [];
      supportersByProject[projectId].push(item);
    }
  }

  const pRows = pSheet.getDataRange().getValues();
  const projects = [];
  for (let i = 1; i < pRows.length; i++) {
    const r = pRows[i];
    if (!r[0]) continue;
    const id = String(r[0]);
    projects.push({
      id,
      title: String(r[1] || ''),
      targetAmount: Number(r[2]) || 0,
      artworkUrl: String(r[3] || ''),
      promptPayId: String(r[4] || '').replace(/^'/, ''),
      accountName: String(r[5] || ''),
      bankName: String(r[6] || ''),
      bankAccountNumber: String(r[7] || '').replace(/^'/, ''),
      lineUrl: String(r[8] || ''),
      previewImageUrl: String(r[10] || ''),
      supporters: supportersByProject[id] || [],
      pendingSupporters: pendingByProject[id] || [],
    });
  }

  return projects;
}

function doGet(e) {
  try {
    const projects = readAllProjects();
    return jsonResponse({ ok: true, projects });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;

    // Public action: ผู้สนับสนุนกรอกชื่อและจำนวนเงินเพื่อสร้าง QR -> ส่งเข้ารายการรอยืนยัน (ไม่ต้องใช้ PIN)
    if (action === 'submitPendingSupporter') {
      const { pSheet, sSheet } = ensureSheets();
      const projectId = String(body.projectId || '').trim();
      const s = body.supporter || {};
      const amount = Number(s.amount);
      if (!projectId || !Number.isFinite(amount) || amount <= 0) {
        return jsonResponse({ ok: false, error: 'ข้อมูลไม่ครบถ้วน' });
      }
      // ตรวจสอบว่ามีโครงการนี้อยู่จริง
      const pRows = pSheet.getDataRange().getValues();
      let projectExists = false;
      for (let i = 1; i < pRows.length; i++) {
        if (String(pRows[i][0]) === projectId) {
          projectExists = true;
          break;
        }
      }
      if (!projectExists) {
        return jsonResponse({ ok: false, error: 'ไม่พบโครงการ' });
      }

      const cleanName = String(s.name || '').trim().slice(0, 120) || 'ผู้ไม่ประสงค์ออกนาม';
      const nowMs = Date.now();
      // ป้องกันการกดซ้ำชื่อและยอดเดิมภายใน 60 วินาที
      const sRows = sSheet.getDataRange().getValues();
      for (let i = sRows.length - 1; i >= 1; i--) {
        const r = sRows[i];
        const rStatus = String(r[6] || '').trim().toLowerCase();
        if (rStatus === 'pending' && String(r[1]) === projectId && String(r[2]) === cleanName && Number(r[3]) === amount) {
          const createdMs = new Date(r[5]).getTime();
          if (!isNaN(createdMs) && nowMs - createdMs < 60000) {
            return jsonResponse({ ok: true, duplicate: true });
          }
        }
      }

      sSheet.appendRow([
        String(s.id || 'pend-' + nowMs),
        projectId,
        cleanName,
        amount,
        String(s.time || ''),
        new Date(nowMs).toISOString(),
        'pending',
      ]);
      return jsonResponse({ ok: true });
    }

    if (String(body.pin || '') !== String(ADMIN_PIN)) {
      return jsonResponse({ ok: false, error: 'รหัส PIN ไม่ถูกต้อง' });
    }

    if (action === 'verifyPin') {
      return jsonResponse({ ok: true });
    }

    const { pSheet, sSheet } = ensureSheets();

    if (action === 'saveProject') {
      const p = body.project || {};
      const rows = pSheet.getDataRange().getValues();
      const rowValues = [
        String(p.id || 'proj-' + Date.now()),
        String(p.title || ''),
        Number(p.targetAmount) || 0,
        String(p.artworkUrl || ''),
        asTextCell(p.promptPayId),
        String(p.accountName || ''),
        String(p.bankName || ''),
        asTextCell(p.bankAccountNumber),
        String(p.lineUrl || ''),
        new Date().toISOString(),
        String(p.previewImageUrl || ''),
      ];

      let foundRowIndex = -1;
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === rowValues[0]) {
          foundRowIndex = i + 1;
          break;
        }
      }

      if (foundRowIndex > 0) {
        pSheet.getRange(foundRowIndex, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        pSheet.appendRow(rowValues);
      }
      return jsonResponse({ ok: true, projects: readAllProjects() });
    }

    if (action === 'deleteProject') {
      const targetId = String(body.projectId || '');
      const pRows = pSheet.getDataRange().getValues();
      for (let i = pRows.length - 1; i >= 1; i--) {
        if (String(pRows[i][0]) === targetId) {
          pSheet.deleteRow(i + 1);
        }
      }
      const sRows = sSheet.getDataRange().getValues();
      for (let i = sRows.length - 1; i >= 1; i--) {
        if (String(sRows[i][1]) === targetId) {
          sSheet.deleteRow(i + 1);
        }
      }
      return jsonResponse({ ok: true, projects: readAllProjects() });
    }

    if (action === 'addSupporter') {
      const s = body.supporter || {};
      sSheet.appendRow([
        String(s.id || Date.now()),
        String(body.projectId || ''),
        String(s.name || ''),
        Number(s.amount) || 0,
        String(s.time || ''),
        new Date().toISOString(),
        'confirmed',
      ]);
      return jsonResponse({ ok: true, projects: readAllProjects() });
    }

    if (action === 'confirmPendingSupporter') {
      const targetId = String(body.supporterId || '');
      const sRows = sSheet.getDataRange().getValues();
      for (let i = 1; i < sRows.length; i++) {
        if (String(sRows[i][0]) === targetId) {
          const rowNum = i + 1;
          if (body.name !== undefined && String(body.name).trim()) {
            sSheet.getRange(rowNum, 3).setValue(String(body.name).trim());
          }
          if (body.amount !== undefined && Number(body.amount) > 0) {
            sSheet.getRange(rowNum, 4).setValue(Number(body.amount));
          }
          sSheet.getRange(rowNum, 7).setValue('confirmed');
          break;
        }
      }
      return jsonResponse({ ok: true, projects: readAllProjects() });
    }

    if (action === 'deleteSupporter') {
      const targetId = String(body.supporterId || '');
      const sRows = sSheet.getDataRange().getValues();
      for (let i = sRows.length - 1; i >= 1; i--) {
        if (String(sRows[i][0]) === targetId) {
          sSheet.deleteRow(i + 1);
        }
      }
      return jsonResponse({ ok: true, projects: readAllProjects() });
    }

    if (action === 'uploadArtwork') {
      const folder = getOrCreateArtworkFolder();
      const bytes = Utilities.base64Decode(body.base64);
      const blob = Utilities.newBlob(bytes, body.mimeType || 'image/jpeg', body.fileName || 'artwork.jpg');
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      const directUrl = 'https://lh3.googleusercontent.com/d/' + file.getId();
      return jsonResponse({ ok: true, url: directUrl });
    }

    return jsonResponse({ ok: false, error: 'ไม่รู้จักคำสั่ง: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function getOrCreateArtworkFolder() {
  const iter = DriveApp.getFoldersByName(ARTWORK_FOLDER_NAME);
  if (iter.hasNext()) {
    return iter.next();
  }
  const folder = DriveApp.createFolder(ARTWORK_FOLDER_NAME);
  folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return folder;
}
