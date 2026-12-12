(function () {
  const PIN_SESSION_KEY = 'funding_admin_pin';
  let projects = [];
  let activeProjectId = '';
  let pendingArtworkFile = null;
  let pendingArtworkCleared = false;
  let previewSourceImg = null;
  let pendingPreviewCleared = false;
  let currentThankYouDataUrl = '';
  let currentThankYouName = '';
  let cachedThankYouBg = null;
  let adminPin = sessionStorage.getItem(PIN_SESSION_KEY) || '';

  const el = {
    modeBadge: document.getElementById('modeBadge'),
    openPublicBtn: document.getElementById('openPublicBtn'),
    pinGate: document.getElementById('pinGate'),
    pinForm: document.getElementById('pinForm'),
    pinInput: document.getElementById('pinInput'),
    adminContent: document.getElementById('adminContent'),

    projectSelect: document.getElementById('projectSelect'),
    newProjectBtn: document.getElementById('newProjectBtn'),
    shareUrlInput: document.getElementById('shareUrlInput'),
    copyShareUrlBtn: document.getElementById('copyShareUrlBtn'),
    admRaised: document.getElementById('admRaised'),
    admTarget: document.getElementById('admTarget'),
    admRemaining: document.getElementById('admRemaining'),

    addSupporterForm: document.getElementById('addSupporterForm'),
    adminSupporterName: document.getElementById('adminSupporterName'),
    adminSupporterAmount: document.getElementById('adminSupporterAmount'),
    addSupporterSubmitBtn: document.getElementById('addSupporterSubmitBtn'),
    pendingSection: document.getElementById('pendingSection'),
    pendingCountBadge: document.getElementById('pendingCountBadge'),
    pendingList: document.getElementById('pendingList'),
    refreshPendingBtn: document.getElementById('refreshPendingBtn'),
    supporterCount: document.getElementById('supporterCount'),
    supporterList: document.getElementById('supporterList'),

    configForm: document.getElementById('configForm'),
    cfgArtworkFile: document.getElementById('cfgArtworkFile'),
    artworkThumb: document.getElementById('artworkThumb'),
    artworkStatusText: document.getElementById('artworkStatusText'),
    clearArtworkBtn: document.getElementById('clearArtworkBtn'),
    cfgPreviewFile: document.getElementById('cfgPreviewFile'),
    cropFromArtworkBtn: document.getElementById('cropFromArtworkBtn'),
    clearPreviewBtn: document.getElementById('clearPreviewBtn'),
    previewCanvas: document.getElementById('previewCanvas'),
    previewSavedImg: document.getElementById('previewSavedImg'),
    previewStatusText: document.getElementById('previewStatusText'),
    previewSliders: document.getElementById('previewSliders'),
    previewYSlider: document.getElementById('previewYSlider'),
    previewYVal: document.getElementById('previewYVal'),
    previewZoomSlider: document.getElementById('previewZoomSlider'),
    previewZoomVal: document.getElementById('previewZoomVal'),
    cfgTitle: document.getElementById('cfgTitle'),
    cfgTarget: document.getElementById('cfgTarget'),
    cfgPromptPay: document.getElementById('cfgPromptPay'),
    cfgAccountName: document.getElementById('cfgAccountName'),
    cfgBankName: document.getElementById('cfgBankName'),
    cfgBankAccount: document.getElementById('cfgBankAccount'),
    cfgLineUrl: document.getElementById('cfgLineUrl'),
    saveProjectBtn: document.getElementById('saveProjectBtn'),
    deleteProjectBtn: document.getElementById('deleteProjectBtn'),
    localToolsRow: document.getElementById('localToolsRow'),
    exportDataBtn: document.getElementById('exportDataBtn'),
    resetDemoBtn: document.getElementById('resetDemoBtn'),
    thankYouModalBackdrop: document.getElementById('thankYouModalBackdrop'),
    closeThankYouBtn: document.getElementById('closeThankYouBtn'),
    thankYouImage: document.getElementById('thankYouImage'),
    shareThankYouBtn: document.getElementById('shareThankYouBtn'),
    downloadThankYouBtn: document.getElementById('downloadThankYouBtn'),
    toast: document.getElementById('toast'),
  };

  function formatNumber(num) {
    return Number(num || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.toast.classList.remove('show');
    }, 2600);
  }

  function getProjectStats(p) {
    const target = Math.max(1, Number(p && p.targetAmount) || 0);
    const raised = ((p && p.supporters) || []).reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    return { target, raised, isCompleted: raised >= target };
  }

  function getActiveProject() {
    if (!projects.length) return null;
    const found = projects.find((p) => p.id === activeProjectId);
    if (found) return found;
    const openProjects = projects.filter((p) => !getProjectStats(p).isCompleted);
    const fallback = openProjects.length > 0 ? openProjects[openProjects.length - 1] : projects[projects.length - 1];
    activeProjectId = fallback.id;
    return fallback;
  }

  function buildPublicUrl(project, freshBust) {
    const id = typeof project === 'string' ? project : project.id;
    const base = location.href.replace(/admin\.html.*$/, '');
    if (freshBust) {
      const stamp = Date.now().toString(36).slice(-5);
      return `${base}?p=${encodeURIComponent(id)}&v=${stamp}`;
    }
    const imgKey = typeof project === 'object' ? (project.previewImageUrl || project.artworkUrl || '') : '';
    const match = String(imgKey).match(/\/d\/([a-zA-Z0-9_-]{6})/);
    const vParam = match ? `&v=${match[1]}` : '';
    return `${base}?p=${encodeURIComponent(id)}${vParam}`;
  }

  function render() {
    const isCloud = window.DataStore.isCloudMode();
    el.modeBadge.textContent = isCloud ? 'เชื่อมต่อ Google Sheets แล้ว' : 'โหมดทดสอบในเครื่อง (localStorage)';
    el.modeBadge.classList.toggle('cloud', isCloud);
    el.localToolsRow.style.display = isCloud ? 'none' : 'grid';

    const project = getActiveProject();
    if (!project) return;

    const supporters = project.supporters || [];
    const target = Math.max(1, Number(project.targetAmount) || 0);
    const raised = supporters.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const remaining = Math.max(0, target - raised);

    el.admRaised.textContent = formatNumber(raised);
    el.admTarget.textContent = formatNumber(target);
    el.admRemaining.textContent = formatNumber(remaining);

    const publicUrl = buildPublicUrl(project);
    el.shareUrlInput.value = publicUrl;
    el.openPublicBtn.href = `${publicUrl}&from=admin`;

    const openProjects = [];
    const completedProjects = [];
    projects.forEach((p) => {
      const st = getProjectStats(p);
      if (st.isCompleted) {
        completedProjects.push({ p, st });
      } else {
        openProjects.push({ p, st });
      }
    });

    const optGroups = [];
    if (openProjects.length > 0) {
      const opts = openProjects
        .map(
          ({ p, st }) =>
            `<option value="${escapeHtml(p.id)}" ${p.id === project.id ? 'selected' : ''}>${escapeHtml(p.title)} (${formatNumber(st.raised)} / ${formatNumber(st.target)} ฿)</option>`
        )
        .join('');
      optGroups.push(`<optgroup label="กำลังเปิดรับสนับสนุน (${openProjects.length})">${opts}</optgroup>`);
    }
    if (completedProjects.length > 0) {
      const opts = completedProjects
        .map(
          ({ p, st }) =>
            `<option value="${escapeHtml(p.id)}" ${p.id === project.id ? 'selected' : ''}>✓ ${escapeHtml(p.title)} (ครบ ${formatNumber(st.target)} ฿)</option>`
        )
        .join('');
      optGroups.push(`<optgroup label="ครบเป้าหมายแล้ว — ดูย้อนหลัง (${completedProjects.length})">${opts}</optgroup>`);
    }
    el.projectSelect.innerHTML = optGroups.join('');

    const pending = project.pendingSupporters || [];
    el.pendingCountBadge.textContent = String(pending.length);
    el.pendingSection.classList.toggle('has-items', pending.length > 0);
    if (pending.length === 0) {
      el.pendingList.innerHTML =
        '<li class="empty-state" style="padding: 8px 0 2px;">ยังไม่มีรายการรอยืนยัน</li>';
    } else {
      el.pendingList.innerHTML = pending
        .slice()
        .reverse()
        .map(
          (s) => `
          <li class="supporter-item pending-item">
            <div style="min-width: 0; flex: 1;">
              <div class="supporter-name">${escapeHtml(s.name)}</div>
              <div class="supporter-time">${escapeHtml(window.DataStore.formatThaiDateTime(s.time))}</div>
            </div>
            <div class="pending-actions">
              <span class="pending-amount">+${formatNumber(s.amount)} ฿</span>
              <button type="button" class="btn-confirm-text" data-confirm-id="${escapeHtml(s.id)}">✓ ยืนยัน</button>
              <button type="button" class="btn-danger-text" data-delete-pending-id="${escapeHtml(s.id)}">ลบ</button>
            </div>
          </li>
        `
        )
        .join('');
    }

    el.supporterCount.textContent = String(supporters.length);
    if (supporters.length === 0) {
      el.supporterList.innerHTML = '<li class="empty-state">ยังไม่มีรายชื่อผู้สนับสนุน</li>';
    } else {
      el.supporterList.innerHTML = supporters
        .slice()
        .reverse()
        .map(
          (s) => `
          <li class="supporter-item">
            <div class="supporter-info">
              <div class="supporter-name">${escapeHtml(s.name)}</div>
              <div class="supporter-time">${escapeHtml(window.DataStore.formatThaiDateTime(s.time))}</div>
            </div>
            <div class="supporter-right">
              <span class="supporter-amount">+${formatNumber(s.amount)} ฿</span>
              <button type="button" class="btn-card-icon" data-card-id="${escapeHtml(s.id)}" title="สร้างการ์ดขอบคุณ" aria-label="สร้างการ์ดขอบคุณ">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2"></rect>
                  <circle cx="8.5" cy="9.5" r="1.5"></circle>
                  <path d="M21 15l-5-5L5 20"></path>
                </svg>
              </button>
              <button type="button" class="btn-danger-text" data-delete-id="${escapeHtml(s.id)}">ลบ</button>
            </div>
          </li>
        `
        )
        .join('');
    }

    el.cfgTitle.value = project.title || '';
    el.cfgTarget.value = project.targetAmount || 0;
    el.cfgPromptPay.value = project.promptPayId || '';
    el.cfgAccountName.value = project.accountName || '';
    el.cfgBankName.value = project.bankName || '';
    el.cfgBankAccount.value = project.bankAccountNumber || '';
    el.cfgLineUrl.value = project.lineUrl || '';

    if (pendingArtworkCleared) {
      el.artworkThumb.style.display = 'none';
      el.artworkStatusText.textContent = 'เตรียมลบรูป Artwork (กด "บันทึกโครงการ" เพื่อยืนยัน)';
    } else if (pendingArtworkFile) {
      el.artworkThumb.src = URL.createObjectURL(pendingArtworkFile);
      el.artworkThumb.style.display = 'block';
      el.artworkStatusText.textContent = `เลือกรูปใหม่: ${pendingArtworkFile.name} (กด "บันทึกโครงการ" เพื่ออัปโหลด)`;
    } else if (project.artworkUrl) {
      el.artworkThumb.src = project.artworkUrl;
      el.artworkThumb.style.display = 'block';
      el.artworkStatusText.textContent = 'ใช้รูป Artwork ปัจจุบัน';
    } else {
      el.artworkThumb.style.display = 'none';
      el.artworkStatusText.textContent = 'ยังไม่มีรูป Artwork';
    }

    // 1:1 LINE Preview Image UI
    if (pendingPreviewCleared) {
      el.previewCanvas.style.display = 'none';
      el.previewSavedImg.style.display = 'none';
      el.previewSliders.style.display = 'none';
      el.previewStatusText.textContent = 'เตรียมลบรูปปก 1:1 (กด "บันทึกโครงการ" เพื่อยืนยัน)';
    } else if (previewSourceImg) {
      el.previewCanvas.style.display = 'block';
      el.previewSavedImg.style.display = 'none';
      el.previewSliders.style.display = 'block';
      el.previewStatusText.textContent = 'ปรับตำแหน่ง/ซูม แล้วกด "บันทึกโครงการ" เพื่ออัปโหลดปก 1:1';
      drawSquareCrop(el.previewCanvas, previewSourceImg);
    } else if (project.previewImageUrl) {
      el.previewCanvas.style.display = 'none';
      el.previewSavedImg.src = project.previewImageUrl;
      el.previewSavedImg.style.display = 'block';
      el.previewSliders.style.display = 'none';
      el.previewStatusText.textContent = 'ใช้รูปปก 1:1 ปัจจุบัน (แสดงตอนส่งลิงก์ใน LINE)';
    } else {
      el.previewCanvas.style.display = 'none';
      el.previewSavedImg.style.display = 'none';
      el.previewSliders.style.display = 'none';
      el.previewStatusText.textContent = 'ยังไม่ได้ตั้งรูปปก 1:1 (จะใช้รูป Artwork หลักแทน)';
    }

    el.deleteProjectBtn.disabled = projects.length <= 1;
    el.deleteProjectBtn.style.opacity = projects.length <= 1 ? '0.45' : '1';
  }

  function drawSquareCrop(canvas, img) {
    const size = canvas.width;
    const ctx = canvas.getContext('2d');
    const zoom = Number(el.previewZoomSlider.value || 100) / 100;
    const yPct = Number(el.previewYSlider.value || 0) / 100;

    el.previewYVal.textContent = `${Math.round(yPct * 100)}%`;
    el.previewZoomVal.textContent = `${Math.round(zoom * 100)}%`;

    // Cover-fit into square, then apply zoom
    const baseScale = Math.max(size / img.width, size / img.height);
    const scale = baseScale * zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    const dx = (size - drawW) / 2;
    const dy = (size - drawH) * yPct;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  function exportPreviewSquareDataUrl(img) {
    const offscreen = document.createElement('canvas');
    offscreen.width = 1080;
    offscreen.height = 1080;
    drawSquareCrop(offscreen, img);
    return offscreen.toDataURL('image/jpeg', 0.88);
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
        img.onload = () => resolve(img);
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => reject(new Error('ไม่สามารถดึงรูปเดิมมาครอปได้ กรุณาเลือกไฟล์รูปจากเครื่องแทน'));
      img.onload = () => resolve(img);
      img.src = url;
    });
  }

  function resetPendingMedia() {
    pendingArtworkFile = null;
    pendingArtworkCleared = false;
    previewSourceImg = null;
    pendingPreviewCleared = false;
    el.cfgArtworkFile.value = '';
    el.cfgPreviewFile.value = '';
    el.previewYSlider.value = '0';
    el.previewZoomSlider.value = '100';
  }

  async function loadAll() {
    projects = await window.DataStore.fetchProjects();
    if (!activeProjectId && projects.length > 0) {
      const openProjects = projects.filter((p) => !getProjectStats(p).isCompleted);
      const initial = openProjects.length > 0 ? openProjects[openProjects.length - 1] : projects[projects.length - 1];
      activeProjectId = initial.id;
    }
    render();
  }

  // PIN gate when connected to Google Sheets
  el.pinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const entered = el.pinInput.value.trim();
    if (!entered) return;
    try {
      await window.DataStore.verifyPin(entered);
      adminPin = entered;
      sessionStorage.setItem(PIN_SESSION_KEY, adminPin);
      el.pinGate.style.display = 'none';
      el.adminContent.style.display = 'block';
      await loadAll();
      showToast('เข้าสู่ระบบสำเร็จ');
    } catch (err) {
      showToast(err.message || 'รหัส PIN ไม่ถูกต้อง');
    }
  });

  el.projectSelect.addEventListener('change', () => {
    activeProjectId = el.projectSelect.value;
    resetPendingMedia();
    render();
  });

  el.copyShareUrlBtn.addEventListener('click', () => {
    const project = getActiveProject();
    if (!project) return;
    // สร้างรหัส &v=... ใหม่ทุกครั้งที่กดคัดลอก เพื่อให้ LINE โหลดยอดล่าสุดและรูปปกใหม่เสมอ
    const text = buildPublicUrl(project, true);
    el.shareUrlInput.value = text;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('คัดลอกลิงก์ใหม่สำหรับส่งใน LINE แล้ว'));
    } else {
      el.shareUrlInput.select();
      document.execCommand('copy');
      showToast('คัดลอกลิงก์ใหม่แล้ว');
    }
  });

  el.newProjectBtn.addEventListener('click', async () => {
    const current = getActiveProject() || {};
    const newProj = {
      id: 'proj-' + Date.now(),
      title: `โครงการใหม่ #${projects.length + 1}`,
      targetAmount: 5000,
      artworkUrl: '',
      previewImageUrl: '',
      promptPayId: current.promptPayId || '0812345678',
      accountName: current.accountName || 'นายสมชาย ตัวอย่าง',
      bankName: current.bankName || 'ธนาคารกสิกรไทย',
      bankAccountNumber: current.bankAccountNumber || '',
      lineUrl: current.lineUrl || '',
      supporters: [],
    };
    try {
      projects = await window.DataStore.saveProject(newProj, adminPin);
      activeProjectId = newProj.id;
      resetPendingMedia();
      render();
      showToast('สร้างโครงการใหม่แล้ว');
    } catch (err) {
      showToast(err.message);
    }
  });

  el.cfgArtworkFile.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    pendingArtworkFile = file;
    pendingArtworkCleared = false;
    render();
  });

  el.clearArtworkBtn.addEventListener('click', () => {
    pendingArtworkFile = null;
    pendingArtworkCleared = true;
    el.cfgArtworkFile.value = '';
    render();
  });

  el.cfgPreviewFile.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      previewSourceImg = await loadImageFromFile(file);
      pendingPreviewCleared = false;
      el.previewYSlider.value = '50';
      el.previewZoomSlider.value = '100';
      render();
    } catch (err) {
      showToast(err.message || 'โหลดรูปไม่สำเร็จ');
    }
  });

  el.cropFromArtworkBtn.addEventListener('click', async () => {
    const project = getActiveProject();
    try {
      if (pendingArtworkFile) {
        previewSourceImg = await loadImageFromFile(pendingArtworkFile);
      } else if (project && project.artworkUrl) {
        previewSourceImg = await loadImageFromUrl(project.artworkUrl);
      } else {
        showToast('ยังไม่มีรูป Artwork ให้ดึงมาครอปครับ');
        return;
      }
      pendingPreviewCleared = false;
      el.previewYSlider.value = '0';
      el.previewZoomSlider.value = '100';
      render();
      showToast('ดึงรูป Artwork มาครอป 1:1 แล้ว ปรับเลื่อนขึ้น-ลงได้เลย');
    } catch (err) {
      showToast(err.message || 'ไม่สามารถดึงรูปมาครอปได้');
    }
  });

  el.clearPreviewBtn.addEventListener('click', () => {
    previewSourceImg = null;
    pendingPreviewCleared = true;
    el.cfgPreviewFile.value = '';
    render();
  });

  el.previewYSlider.addEventListener('input', () => {
    if (previewSourceImg) drawSquareCrop(el.previewCanvas, previewSourceImg);
  });

  el.previewZoomSlider.addEventListener('input', () => {
    if (previewSourceImg) drawSquareCrop(el.previewCanvas, previewSourceImg);
  });

  el.addSupporterForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const project = getActiveProject();
    if (!project) return;
    const name = el.adminSupporterName.value.trim();
    const amount = Number(el.adminSupporterAmount.value);
    if (!name || !Number.isFinite(amount) || amount <= 0) return;

    const timeStr = window.DataStore.formatThaiDateTime(new Date());

    el.addSupporterSubmitBtn.disabled = true;
    el.addSupporterSubmitBtn.textContent = 'กำลังบันทึก...';
    try {
      const newSupporter = { id: String(Date.now()), name, amount, time: timeStr };
      projects = await window.DataStore.addSupporter(project.id, newSupporter, adminPin);
      el.adminSupporterName.value = '';
      el.adminSupporterAmount.value = '';
      render();
      showToast(`บันทึกยอด ${formatNumber(amount)} บาท เรียบร้อย`);
      // เปิดการ์ดขอบคุณให้อัตโนมัติเพื่อให้ส่งเข้า LINE ได้ทันที
      openThankYouCard(newSupporter, getActiveProject());
    } catch (err) {
      showToast(err.message || 'บันทึกไม่สำเร็จ');
    } finally {
      el.addSupporterSubmitBtn.disabled = false;
      el.addSupporterSubmitBtn.textContent = 'บันทึกยอดเข้าโครงการนี้';
    }
  });

  el.refreshPendingBtn.addEventListener('click', async () => {
    el.refreshPendingBtn.disabled = true;
    el.refreshPendingBtn.textContent = 'กำลังโหลด...';
    try {
      await loadAll();
      showToast('อัปเดตรายการล่าสุดแล้ว');
    } catch (err) {
      showToast(err.message || 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      el.refreshPendingBtn.disabled = false;
      el.refreshPendingBtn.textContent = '↻ รีเฟรช';
    }
  });

  el.pendingList.addEventListener('click', async (e) => {
    const confirmBtn = e.target.closest('[data-confirm-id]');
    if (confirmBtn) {
      const project = getActiveProject();
      if (!project) return;
      const supporterId = confirmBtn.dataset.confirmId;
      const pendingItem = (project.pendingSupporters || []).find((s) => String(s.id) === String(supporterId));
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'กำลังยืนยัน...';
      try {
        projects = await window.DataStore.confirmPendingSupporter(project.id, supporterId, adminPin);
        render();
        showToast(
          pendingItem
            ? `ยืนยันยอด ${formatNumber(pendingItem.amount)} บาท (${pendingItem.name}) แล้ว`
            : 'ยืนยันยอดเรียบร้อย'
        );
        if (pendingItem) {
          openThankYouCard(pendingItem, getActiveProject());
        }
      } catch (err) {
        showToast(err.message || 'ยืนยันยอดไม่สำเร็จ');
        confirmBtn.disabled = false;
        confirmBtn.textContent = '✓ ยืนยัน';
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-pending-id]');
    if (!delBtn) return;
    const project = getActiveProject();
    if (!project) return;
    const supporterId = delBtn.dataset.deletePendingId;
    delBtn.disabled = true;
    try {
      projects = await window.DataStore.deleteSupporter(project.id, supporterId, adminPin);
      render();
      showToast('ลบรายการรอยืนยันแล้ว');
    } catch (err) {
      showToast(err.message || 'ลบไม่สำเร็จ');
      delBtn.disabled = false;
    }
  });

  // อัปเดตยอดรอยืนยันอัตโนมัติเมื่อสลับจากแอป LINE กลับมาที่หน้า Admin
  let lastAutoRefreshAt = 0;
  function silentRefreshOnReturn() {
    if (el.adminContent.style.display === 'none') return;
    const now = Date.now();
    if (now - lastAutoRefreshAt < 5000) return;
    lastAutoRefreshAt = now;
    loadAll().catch(() => {});
  }
  window.addEventListener('focus', silentRefreshOnReturn);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') silentRefreshOnReturn();
  });

  el.supporterList.addEventListener('click', async (e) => {
    const cardBtn = e.target.closest('[data-card-id]');
    if (cardBtn) {
      const project = getActiveProject();
      if (!project) return;
      const supporter = (project.supporters || []).find((s) => String(s.id) === String(cardBtn.dataset.cardId));
      if (supporter) openThankYouCard(supporter, project);
      return;
    }

    const btn = e.target.closest('[data-delete-id]');
    if (!btn) return;
    const project = getActiveProject();
    if (!project) return;
    const supporterId = btn.dataset.deleteId;
    try {
      projects = await window.DataStore.deleteSupporter(project.id, supporterId, adminPin);
      render();
      showToast('ลบรายการแล้ว');
    } catch (err) {
      showToast(err.message || 'ลบไม่สำเร็จ');
    }
  });

  function loadThankYouBg() {
    if (cachedThankYouBg) return Promise.resolve(cachedThankYouBg);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        cachedThankYouBg = img;
        resolve(img);
      };
      img.onerror = () => reject(new Error('ไม่สามารถโหลดภาพพื้นหลังการ์ดขอบคุณได้'));
      img.src = 'assets/thankyou-bg.jpg';
    });
  }

  function wrapThaiText(ctx, text, maxWidth) {
    const str = String(text || '').trim();
    if (!str) return [];
    let tokens = [];
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
      for (const seg of segmenter.segment(str)) {
        tokens.push(seg.segment);
      }
    } else {
      tokens = str.split(/(\s+)/);
    }

    const lines = [];
    let current = '';
    for (const tok of tokens) {
      const test = current + tok;
      if (ctx.measureText(test.trim()).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current.trim());
        current = tok.trimStart();
      }
    }
    if (current.trim()) lines.push(current.trim());
    return lines;
  }

  function wrapThaiSupporterName(ctx, text, maxWidth) {
    const raw = String(text || '').trim();
    if (!raw) return [];

    // คำนำหน้า/คำเชื่อมที่ไม่ควรปล่อยให้ค้างอยู่ท้ายบรรทัดคนเดียว
    const stickyPrefixes = new Set([
      'คุณ',
      'คุณพ่อ',
      'คุณแม่',
      'พญ.',
      'นพ.',
      'ดร.',
      'ผศ.',
      'รศ.',
      'ศ.',
      'พระ',
      'พระครู',
      'แม่ชี',
      'ครอบครัว',
      'และ',
      'พร้อม',
      'อุทิศให้',
      'นาย',
      'นาง',
      'น.ส.',
      'นางสาว',
      'ด.ช.',
      'ด.ญ.',
    ]);

    const paragraphs = raw.split(/\r?\n/);
    const allLines = [];

    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) continue;

      const rawWords = trimmed.split(/\s+/).filter(Boolean);
      const chunks = [];
      for (let i = 0; i < rawWords.length; i++) {
        const w = rawWords[i];
        if (stickyPrefixes.has(w) && i + 1 < rawWords.length) {
          chunks.push(`${w} ${rawWords[i + 1]}`);
          i++;
        } else {
          chunks.push(w);
        }
      }

      let current = '';
      for (const chunk of chunks) {
        const candidate = current ? `${current} ${chunk}` : chunk;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          if (current) {
            allLines.push(current);
            current = '';
          }
          // ถ้าคำเดี่ยวไม่มีเว้นวรรคยาวเกินกรอบ ให้ใช้ตัวตัดคำภาษาไทยช่วยตัดอย่างถูกต้อง
          if (ctx.measureText(chunk).width > maxWidth) {
            const subLines = wrapThaiText(ctx, chunk, maxWidth);
            for (let j = 0; j < subLines.length - 1; j++) {
              allLines.push(subLines[j]);
            }
            current = subLines[subLines.length - 1] || '';
          } else {
            current = chunk;
          }
        }
      }
      if (current) allLines.push(current);
    }

    return allLines;
  }

  async function renderThankYouCardDataUrl(supporter, project) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const bg = await loadThankYouBg();

    // วาดความละเอียด 2x (1152x2048) เพื่อความคมชัดของตัวอักษรไทย
    const W = 1152;
    const H = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(bg, 0, 0, W, H);

    const textColor = '#1c2b47';
    const centerX = W / 2;
    const maxTextWidth = W * 0.74; // เว้นระยะขอบซ้าย-ขวาให้อยู่ในกล่องโปร่งแสงพอดี
    const boxCenterY = H * 0.665; // กึ่งกลางกล่องโปร่งแสงในภาพพื้นหลัง
    const maxBoxHeight = H * 0.305; // ความสูงปลอดภัยภายในกล่องโปร่งแสง

    const supporterName = String(supporter.name || '').trim();
    const amountText = `เป็นจำนวนเงิน  ${formatNumber(supporter.amount)} บาท`;

    // ปรับขนาดฟอนต์ให้ใหญ่ชัดเจน และย่อลงเท่าที่จำเป็นเฉพาะกรณีหลายบรรทัดเกินความสูงกล่อง
    let scale = 1.0;
    let items = [];
    let totalH = 0;

    while (scale >= 0.68) {
      const nameFontSize = Math.round(64 * scale);
      const subFontSize = Math.round(48 * scale);
      const titleFontSize = Math.round(50 * scale);
      const amountFontSize = Math.round(54 * scale);

      ctx.font = `700 ${nameFontSize}px "Prompt", sans-serif`;
      const nameLines = wrapThaiSupporterName(ctx, supporterName, maxTextWidth);

      ctx.font = `600 ${titleFontSize}px "Prompt", sans-serif`;
      const titleLines = wrapThaiText(ctx, project.title || '', maxTextWidth).slice(0, 3);

      items = [
        ...nameLines.map((line, idx) => ({
          text: line,
          font: `700 ${nameFontSize}px "Prompt", sans-serif`,
          lineH: nameFontSize * (nameLines.length > 1 ? 1.28 : 1.38),
          extraTop: idx === 0 ? 0 : 0,
        })),
        {
          text: 'ร่วมสนับสนุน',
          font: `600 ${subFontSize}px "Prompt", sans-serif`,
          lineH: subFontSize * 1.42,
          extraTop: nameLines.length > 1 ? Math.round(10 * scale) : 0,
        },
        ...titleLines.map((line) => ({
          text: line,
          font: `600 ${titleFontSize}px "Prompt", sans-serif`,
          lineH: titleFontSize * 1.32,
        })),
        {
          text: amountText,
          font: `700 ${amountFontSize}px "Prompt", sans-serif`,
          lineH: amountFontSize * 1.48,
          extraTop: Math.round(10 * scale),
        },
      ];

      totalH = items.reduce((sum, it) => sum + it.lineH + (it.extraTop || 0), 0);
      if (totalH <= maxBoxHeight) break;
      scale -= 0.05;
    }

    let y = boxCenterY - totalH / 2;

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const item of items) {
      y += item.extraTop || 0;
      ctx.font = item.font;
      ctx.fillText(item.text, centerX, y + item.lineH / 2, maxTextWidth);
      y += item.lineH;
    }

    return canvas.toDataURL('image/jpeg', 0.92);
  }

  async function openThankYouCard(supporter, project) {
    try {
      showToast('กำลังสร้างการ์ดขอบคุณ...');
      currentThankYouDataUrl = await renderThankYouCardDataUrl(supporter, project);
      currentThankYouName = String(supporter.name || 'supporter').replace(/\s+/g, '_');
      el.thankYouImage.src = currentThankYouDataUrl;
      el.thankYouModalBackdrop.classList.add('show');
    } catch (err) {
      showToast(err.message || 'สร้างการ์ดขอบคุณไม่สำเร็จ');
    }
  }

  function closeThankYouModal() {
    el.thankYouModalBackdrop.classList.remove('show');
  }

  el.closeThankYouBtn.addEventListener('click', closeThankYouModal);
  el.thankYouModalBackdrop.addEventListener('click', (e) => {
    if (e.target === el.thankYouModalBackdrop) closeThankYouModal();
  });

  function downloadCurrentThankYou() {
    if (!currentThankYouDataUrl) return;
    const a = document.createElement('a');
    a.href = currentThankYouDataUrl;
    a.download = `thankyou-${currentThankYouName}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  el.downloadThankYouBtn.addEventListener('click', () => {
    downloadCurrentThankYou();
    showToast('บันทึกรูปการ์ดขอบคุณแล้ว');
  });

  el.shareThankYouBtn.addEventListener('click', async () => {
    if (!currentThankYouDataUrl) return;
    try {
      const res = await fetch(currentThankYouDataUrl);
      const blob = await res.blob();
      const file = new File([blob], `thankyou-${currentThankYouName}.jpg`, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'การ์ดขอบคุณผู้สนับสนุน',
        });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    // ถ้าเบราว์เซอร์ (เช่น บนคอม) ไม่รองรับแชร์ไฟล์ตรง ให้ดาวน์โหลดแทน
    downloadCurrentThankYou();
    showToast('บันทึกรูปแล้ว สามารถลากส่งเข้าแชท LINE ได้เลย');
  });

  el.configForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const project = getActiveProject();
    if (!project) return;

    try {
      window.PromptPay.generatePayload(el.cfgPromptPay.value, 1);
    } catch (err) {
      showToast(err.message);
      return;
    }

    el.saveProjectBtn.disabled = true;
    el.saveProjectBtn.textContent = 'กำลังบันทึก...';
    try {
      let artworkUrl = project.artworkUrl || '';
      if (pendingArtworkCleared) {
        artworkUrl = '';
      } else if (pendingArtworkFile) {
        el.saveProjectBtn.textContent = 'กำลังอัปโหลด Artwork...';
        artworkUrl = await window.DataStore.uploadArtwork(pendingArtworkFile, project.id, adminPin);
      }

      let previewImageUrl = project.previewImageUrl || '';
      if (pendingPreviewCleared) {
        previewImageUrl = '';
      } else if (previewSourceImg) {
        el.saveProjectBtn.textContent = 'กำลังอัปโหลดรูปปก 1:1...';
        const squareDataUrl = exportPreviewSquareDataUrl(previewSourceImg);
        previewImageUrl = await window.DataStore.uploadImageDataUrl(
          squareDataUrl,
          `preview-${project.id}-${Date.now()}.jpg`,
          project.id,
          adminPin
        );
      }

      const updated = {
        ...project,
        title: el.cfgTitle.value.trim() || project.title,
        targetAmount: Math.max(1, Number(el.cfgTarget.value) || 1000),
        artworkUrl,
        previewImageUrl,
        promptPayId: el.cfgPromptPay.value.trim(),
        accountName: el.cfgAccountName.value.trim() || '-',
        bankName: el.cfgBankName.value.trim(),
        bankAccountNumber: el.cfgBankAccount.value.trim(),
        lineUrl: el.cfgLineUrl.value.trim(),
      };

      projects = await window.DataStore.saveProject(updated, adminPin);
      resetPendingMedia();
      render();
      showToast('บันทึกข้อมูลโครงการเรียบร้อย');
    } catch (err) {
      showToast(err.message || 'บันทึกไม่สำเร็จ');
    } finally {
      el.saveProjectBtn.disabled = false;
      el.saveProjectBtn.textContent = 'บันทึกโครงการ';
    }
  });

  el.deleteProjectBtn.addEventListener('click', async () => {
    if (projects.length <= 1) return;
    const project = getActiveProject();
    if (!project) return;
    try {
      projects = await window.DataStore.deleteProject(project.id, adminPin);
      activeProjectId = projects[0] ? projects[0].id : '';
      pendingArtworkFile = null;
      pendingArtworkCleared = false;
      render();
      showToast('ลบโครงการแล้ว');
    } catch (err) {
      showToast(err.message || 'ลบไม่สำเร็จ');
    }
  });

  el.exportDataBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(projects, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `funding-projects-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('ส่งออกข้อมูล JSON แล้ว');
  });

  el.resetDemoBtn.addEventListener('click', () => {
    projects = window.DataStore.resetLocalDemo();
    activeProjectId = projects[0].id;
    pendingArtworkFile = null;
    pendingArtworkCleared = false;
    render();
    showToast('รีเซ็ตเป็นข้อมูลเริ่มต้นแล้ว');
  });

  async function init() {
    if (window.DataStore.isCloudMode()) {
      el.modeBadge.textContent = 'เชื่อมต่อ Google Sheets แล้ว';
      el.modeBadge.classList.add('cloud');
      if (!adminPin) {
        el.pinGate.style.display = 'block';
        el.adminContent.style.display = 'none';
        return;
      }
      try {
        await window.DataStore.verifyPin(adminPin);
      } catch (_) {
        sessionStorage.removeItem(PIN_SESSION_KEY);
        adminPin = '';
        el.pinGate.style.display = 'block';
        el.adminContent.style.display = 'none';
        return;
      }
    }
    el.pinGate.style.display = 'none';
    el.adminContent.style.display = 'block';
    await loadAll();
  }

  init();
})();
