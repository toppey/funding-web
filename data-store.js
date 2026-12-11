/**
 * Shared Data Layer: supports both Google Sheets (via GAS Web App) and Local Mode (localStorage).
 */
(function () {
  const STORAGE_KEY = 'funding_web_projects_v3';

  const DEFAULT_PROJECTS = [
    {
      id: 'cubase-pro16',
      title: 'อัพเดทซอฟต์แวร์ Cubase Pro 16',
      targetAmount: 3800,
      artworkUrl: 'assets/cubase-pro16.jpg',
      promptPayId: '0812345678',
      accountName: 'นายสมชาย ตัวอย่าง',
      bankName: 'ธนาคารกสิกรไทย',
      bankAccountNumber: '',
      lineUrl: '',
      supporters: [
        { id: '1', name: 'พี่เอก', amount: 1000, time: 'วันนี้ 10:15' },
        { id: '2', name: 'น้องมิ้น', amount: 500, time: 'วันนี้ 13:40' },
      ],
    },
  ];

  function getApiUrl() {
    return (window.APP_CONFIG && window.APP_CONFIG.GAS_API_URL || '').trim();
  }

  function isCloudMode() {
    return Boolean(getApiUrl());
  }

  function loadLocalProjects() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_PROJECTS));
  }

  function saveLocalProjects(projects) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  }

  async function gasPost(payload) {
    const url = getApiUrl();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data || data.ok === false) {
      throw new Error((data && data.error) || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ Google Sheets');
    }
    return data;
  }

  async function fetchProjects() {
    if (!isCloudMode()) {
      return loadLocalProjects();
    }
    const url = `${getApiUrl()}?action=getData&t=${Date.now()}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data || data.ok === false) {
      throw new Error((data && data.error) || 'ไม่สามารถดึงข้อมูลจาก Google Sheets ได้');
    }
    return Array.isArray(data.projects) ? data.projects : [];
  }

  async function saveProject(project, pin) {
    if (!isCloudMode()) {
      const list = loadLocalProjects();
      const idx = list.findIndex((p) => p.id === project.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...project };
      } else {
        list.push({ ...project, supporters: project.supporters || [] });
      }
      saveLocalProjects(list);
      return list;
    }
    const res = await gasPost({ action: 'saveProject', pin, project });
    return res.projects;
  }

  async function deleteProject(projectId, pin) {
    if (!isCloudMode()) {
      const list = loadLocalProjects().filter((p) => p.id !== projectId);
      saveLocalProjects(list.length > 0 ? list : JSON.parse(JSON.stringify(DEFAULT_PROJECTS)));
      return loadLocalProjects();
    }
    const res = await gasPost({ action: 'deleteProject', pin, projectId });
    return res.projects;
  }

  async function addSupporter(projectId, supporter, pin) {
    if (!isCloudMode()) {
      const list = loadLocalProjects();
      const target = list.find((p) => p.id === projectId);
      if (target) {
        target.supporters = target.supporters || [];
        target.supporters.push(supporter);
        saveLocalProjects(list);
      }
      return list;
    }
    const res = await gasPost({ action: 'addSupporter', pin, projectId, supporter });
    return res.projects;
  }

  async function submitPendingSupporter(projectId, supporter) {
    if (!isCloudMode()) {
      const list = loadLocalProjects();
      const target = list.find((p) => p.id === projectId);
      if (target) {
        target.pendingSupporters = target.pendingSupporters || [];
        const now = Date.now();
        const isDup = target.pendingSupporters.some(
          (s) =>
            String(s.name) === String(supporter.name) &&
            Number(s.amount) === Number(supporter.amount) &&
            now - Number(s._ts || 0) < 60000
        );
        if (!isDup) {
          target.pendingSupporters.push({ ...supporter, status: 'pending', _ts: now });
          saveLocalProjects(list);
        }
      }
      return { ok: true };
    }
    return gasPost({ action: 'submitPendingSupporter', projectId, supporter });
  }

  async function confirmPendingSupporter(projectId, supporterId, pin, overrides) {
    if (!isCloudMode()) {
      const list = loadLocalProjects();
      const target = list.find((p) => p.id === projectId);
      if (target && Array.isArray(target.pendingSupporters)) {
        const idx = target.pendingSupporters.findIndex((s) => String(s.id) === String(supporterId));
        if (idx >= 0) {
          const item = target.pendingSupporters.splice(idx, 1)[0];
          target.supporters = target.supporters || [];
          target.supporters.push({
            id: item.id,
            name: (overrides && overrides.name) || item.name,
            amount: (overrides && overrides.amount) || item.amount,
            time: item.time,
          });
          saveLocalProjects(list);
        }
      }
      return list;
    }
    const payload = { action: 'confirmPendingSupporter', pin, projectId, supporterId };
    if (overrides && overrides.name) payload.name = overrides.name;
    if (overrides && overrides.amount) payload.amount = overrides.amount;
    const res = await gasPost(payload);
    return res.projects;
  }

  async function deleteSupporter(projectId, supporterId, pin) {
    if (!isCloudMode()) {
      const list = loadLocalProjects();
      const target = list.find((p) => p.id === projectId);
      if (target) {
        if (Array.isArray(target.supporters)) {
          target.supporters = target.supporters.filter((s) => String(s.id) !== String(supporterId));
        }
        if (Array.isArray(target.pendingSupporters)) {
          target.pendingSupporters = target.pendingSupporters.filter((s) => String(s.id) !== String(supporterId));
        }
        saveLocalProjects(list);
      }
      return list;
    }
    const res = await gasPost({ action: 'deleteSupporter', pin, projectId, supporterId });
    return res.projects;
  }

  async function uploadArtwork(file, projectId, pin) {
    const dataUrl = await compressImageFile(file);
    return uploadImageDataUrl(dataUrl, `${projectId}-${Date.now()}.jpg`, projectId, pin);
  }

  async function uploadImageDataUrl(dataUrl, fileName, projectId, pin) {
    if (!isCloudMode()) {
      return dataUrl;
    }
    const base64 = dataUrl.split(',')[1];
    const res = await gasPost({
      action: 'uploadArtwork',
      pin,
      projectId,
      mimeType: 'image/jpeg',
      fileName: fileName || `${projectId}-${Date.now()}.jpg`,
      base64,
    });
    return res.url;
  }

  async function verifyPin(pin) {
    if (!isCloudMode()) return true;
    const res = await gasPost({ action: 'verifyPin', pin });
    return Boolean(res.ok);
  }

  function resetLocalDemo() {
    const fresh = JSON.parse(JSON.stringify(DEFAULT_PROJECTS));
    saveLocalProjects(fresh);
    return fresh;
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
        img.onload = () => {
          const maxW = 900;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  function formatThaiDateTime(raw) {
    if (!raw) return '';
    if (raw instanceof Date && !isNaN(raw.getTime())) {
      const d = raw;
      const day = d.getDate();
      const month = THAI_MONTHS[d.getMonth()];
      const yearBE = d.getFullYear() + 543;
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${day} ${month} ${yearBE} ${hh}:${mm} น.`;
    }
    const str = String(raw).trim();
    // ลบวงเล็บท้ายเช่น (เวลาอินโดจีน) หรือ (Indochina Time) เพื่อให้ทุกเบราว์เซอร์แปลง Date ได้
    const cleaned = str.replace(/\s*\([^)]*\)\s*$/, '');
    // แปลงเฉพาะกรณีเป็นรูปแบบวันที่มาตรฐาน (ISO หรือ GMT/UTC date string จาก Google Sheets)
    if (/^\d{4}-\d{2}-\d{2}T/.test(cleaned) || /GMT|UTC|^[A-Z][a-z]{2}\s+[A-Z][a-z]{2}\s+\d{1,2}\s+\d{4}/.test(cleaned)) {
      const parsed = new Date(cleaned);
      if (!isNaN(parsed.getTime())) {
        return formatThaiDateTime(parsed);
      }
    }
    return str;
  }

  window.DataStore = {
    isCloudMode,
    fetchProjects,
    saveProject,
    deleteProject,
    addSupporter,
    submitPendingSupporter,
    confirmPendingSupporter,
    deleteSupporter,
    uploadArtwork,
    uploadImageDataUrl,
    verifyPin,
    resetLocalDemo,
    formatThaiDateTime,
  };
})();
