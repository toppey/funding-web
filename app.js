(function () {
  const MY_PENDING_KEY = 'funding_my_pending_v1';
  let projects = [];
  let activeProject = null;
  let currentQrDataUrl = '';
  let currentLineMessage = '';
  let currentSubmission = null;
  let lastPendingSignature = '';
  let lastPendingAt = 0;

  const el = {
    appMain: document.getElementById('appMain'),
    posterShell: document.getElementById('posterShell'),
    posterOverlay: document.getElementById('posterOverlay'),
    fallbackTitle: document.getElementById('fallbackTitle'),
    raisedAmount: document.getElementById('raisedAmount'),
    targetAmount: document.getElementById('targetAmount'),
    percentText: document.getElementById('percentText'),
    progressFill: document.getElementById('progressFill'),
    remainingBanner: document.getElementById('remainingBanner'),
    remainingLabel: document.getElementById('remainingLabel'),
    remainingAmount: document.getElementById('remainingAmount'),
    myPendingBanner: document.getElementById('myPendingBanner'),

    supportCard: document.getElementById('supportCard'),
    supportForm: document.getElementById('supportForm'),
    amountInput: document.getElementById('amountInput'),
    supporterNameInput: document.getElementById('supporterNameInput'),
    belowSection: document.getElementById('belowSection'),
    supportersCard: document.getElementById('supportersCard'),

    qrModalBackdrop: document.getElementById('qrModalBackdrop'),
    closeQrBtn: document.getElementById('closeQrBtn'),
    qrStepContent: document.getElementById('qrStepContent'),
    qrDoneContent: document.getElementById('qrDoneContent'),
    qrDoneHeading: document.getElementById('qrDoneHeading'),
    qrDoneSummary: document.getElementById('qrDoneSummary'),
    markDoneBtn: document.getElementById('markDoneBtn'),
    backToProjectBtn: document.getElementById('backToProjectBtn'),
    lineRetryLink: document.getElementById('lineRetryLink'),
    qrAmountText: document.getElementById('qrAmountText'),
    qrAccountName: document.getElementById('qrAccountName'),
    qrPromptPayDisplay: document.getElementById('qrPromptPayDisplay'),
    qrImage: document.getElementById('qrImage'),
    lineNotifyLink: document.getElementById('lineNotifyLink'),
    downloadQrBtn: document.getElementById('downloadQrBtn'),
    copyLineMsgBtn: document.getElementById('copyLineMsgBtn'),
    bankNameDisplay: document.getElementById('bankNameDisplay'),
    bankAccountLabel: document.getElementById('bankAccountLabel'),
    bankAccountDisplay: document.getElementById('bankAccountDisplay'),
    copyAccountBtn: document.getElementById('copyAccountBtn'),

    supporterCount: document.getElementById('supporterCount'),
    supporterList: document.getElementById('supporterList'),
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
    }, 2500);
  }

  function getRequestedProjectId() {
    const params = new URLSearchParams(location.search);
    const fromQuery = (params.get('p') || '').trim();
    if (fromQuery) return fromQuery;
    const fromHash = (location.hash || '').replace(/^#p=/, '').trim();
    return fromHash;
  }

  function getMyPendingMap() {
    try {
      const raw = localStorage.getItem(MY_PENDING_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return {};
  }

  function saveMyPending(projectId, item) {
    try {
      const map = getMyPendingMap();
      map[projectId] = item;
      localStorage.setItem(MY_PENDING_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function clearMyPending(projectId) {
    try {
      const map = getMyPendingMap();
      if (map[projectId]) {
        delete map[projectId];
        localStorage.setItem(MY_PENDING_KEY, JSON.stringify(map));
      }
    } catch (_) {}
  }

  function renderMyPendingBanner(project) {
    if (!el.myPendingBanner || !project) return;
    const map = getMyPendingMap();
    const mine = map[project.id];
    if (!mine) {
      el.myPendingBanner.style.display = 'none';
      return;
    }

    const supporters = project.supporters || [];
    const pendingList = project.pendingSupporters || [];
    const isConfirmed = supporters.some((s) => String(s.id) === String(mine.id));
    const isExpired = Date.now() - Number(mine.createdAt || 0) > 24 * 60 * 60 * 1000;
    const inServerPending = pendingList.some((s) => String(s.id) === String(mine.id));
    const justSubmitted = Date.now() - Number(mine.createdAt || 0) < 120000;

    if (isConfirmed || isExpired || (Array.isArray(project.pendingSupporters) && !inServerPending && !justSubmitted)) {
      clearMyPending(project.id);
      el.myPendingBanner.style.display = 'none';
      return;
    }

    el.myPendingBanner.innerHTML = `⏳ รายการของคุณ (<strong>${escapeHtml(mine.name)}</strong> • <strong>${formatNumber(mine.amount)} บาท</strong>) อยู่ระหว่างรอทีมงานตรวจสอบสลิปและยืนยันยอด`;
    el.myPendingBanner.style.display = 'block';
  }

  function pickActiveProject(list) {
    if (!list || list.length === 0) return null;
    const reqId = getRequestedProjectId();
    if (reqId) {
      const found = list.find((p) => p.id === reqId);
      if (found) return found;
    }
    return list[0];
  }

  function render() {
    if (!activeProject) {
      el.supporterList.innerHTML = '<li class="empty-state">ยังไม่พบข้อมูลโครงการ</li>';
      return;
    }

    const project = activeProject;
    const supporters = project.supporters || [];
    const target = Math.max(1, Number(project.targetAmount) || 0);
    const raised = supporters.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const remaining = Math.max(0, target - raised);
    const percent = Math.min(100, Math.round((raised / target) * 100));
    const isCompleted = remaining === 0;

    document.title = `ร่วมสนับสนุน ${project.title}`;

    if (project.artworkUrl) {
      el.posterShell.classList.remove('no-artwork');
      el.posterShell.style.backgroundImage = `url("${project.artworkUrl}")`;
    } else {
      el.posterShell.classList.add('no-artwork');
      el.posterShell.style.backgroundImage = '';
      el.fallbackTitle.textContent = project.title;
    }

    el.raisedAmount.textContent = formatNumber(raised);
    el.targetAmount.textContent = formatNumber(target);
    el.percentText.textContent = `${percent}%`;
    el.progressFill.style.width = `${percent}%`;
    el.progressFill.classList.toggle('completed', isCompleted);
    el.remainingBanner.classList.toggle('completed', isCompleted);

    if (isCompleted) {
      el.remainingLabel.textContent = 'สถานะโครงการ';
      el.remainingAmount.textContent = 'ครบเป้าหมายแล้ว!';
      // ซ่อนฟอร์มสนับสนุน และย้ายการ์ดรายชื่อผู้สนับสนุนขึ้นมาแสดงบนโปสเตอร์แทน
      el.supportCard.style.display = 'none';
      el.supportersCard.className = 'overlay-card';
      el.posterOverlay.appendChild(el.supportersCard);
      el.belowSection.style.display = 'none';
    } else {
      el.remainingLabel.textContent = 'ยอดที่ยังขาดอีก';
      el.remainingAmount.textContent = `${formatNumber(remaining)} บาท`;
      // แสดงฟอร์มสนับสนุน และวางการ์ดรายชื่อไว้ด้านล่างตามปกติ
      el.supportCard.style.display = '';
      el.supportersCard.className = 'card';
      el.belowSection.appendChild(el.supportersCard);
      el.belowSection.style.display = '';
    }

    renderMyPendingBanner(project);

    el.supporterCount.textContent = String(supporters.length);
    if (supporters.length === 0) {
      el.supporterList.innerHTML = '<li class="empty-state">ยังไม่มีผู้ร่วมสนับสนุน เป็นคนแรกได้เลย!</li>';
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
            <span class="supporter-amount">+${formatNumber(s.amount)} ฿</span>
          </li>
        `
        )
        .join('');
    }
  }

  function renderQrCardDataUrl(payload, amount, accountName) {
    if (typeof window.qrcode !== 'function') {
      throw new Error('ไม่สามารถโหลดไลบรารีสร้าง QR Code ได้ (กรุณาเชื่อมต่ออินเทอร์เน็ต)');
    }
    const qr = window.qrcode(0, 'M');
    qr.addData(payload);
    qr.make();

    const moduleCount = qr.getModuleCount();
    const cellSize = 8;
    const quietZone = 28;
    const qrSize = moduleCount * cellSize;
    const headerH = 56;
    const footerH = 64;
    const width = qrSize + quietZone * 2;
    const height = headerH + qrSize + quietZone * 2 + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#113566';
    ctx.fillRect(0, 0, width, headerH);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('THAI QR PAYMENT • PromptPay', width / 2, headerH / 2);

    ctx.fillStyle = '#000000';
    for (let r = 0; r < moduleCount; r++) {
      for (let c = 0; c < moduleCount; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(quietZone + c * cellSize, headerH + quietZone + r * cellSize, cellSize, cellSize);
        }
      }
    }

    ctx.fillStyle = '#1a56db';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${formatNumber(amount)} บาท`, width / 2, headerH + quietZone * 2 + qrSize + 14);

    ctx.fillStyle = '#374151';
    ctx.font = '15px sans-serif';
    ctx.fillText(accountName || '', width / 2, headerH + quietZone * 2 + qrSize + 42);

    return canvas.toDataURL('image/png');
  }

  function buildLineUrl(lineConfig, message) {
    const trimmed = String(lineConfig || '').trim();
    if (!trimmed) {
      return `https://line.me/R/share?text=${encodeURIComponent(message)}`;
    }
    if (trimmed.startsWith('@')) {
      return `https://line.me/R/oaMessage/${encodeURIComponent(trimmed)}/?${encodeURIComponent(message)}`;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return `https://line.me/ti/p/~${encodeURIComponent(trimmed)}`;
  }

  function copyToClipboard(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(successMsg))
        .catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch (_) {
      showToast('ไม่สามารถคัดลอกอัตโนมัติได้');
    }
    document.body.removeChild(ta);
  }

  el.supportForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!activeProject) return;

    const amount = Number(el.amountInput.value);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('กรุณากรอกจำนวนเงินที่ถูกต้อง');
      return;
    }

    const supporterName = el.supporterNameInput.value.trim();
    const project = activeProject;

    try {
      const payload = window.PromptPay.generatePayload(project.promptPayId, amount);
      currentQrDataUrl = renderQrCardDataUrl(payload, amount, project.accountName);

      el.qrImage.src = currentQrDataUrl;
      el.qrAmountText.textContent = formatNumber(amount);
      el.qrAccountName.textContent = project.accountName;
      el.qrPromptPayDisplay.textContent = window.PromptPay.formatDisplay(project.promptPayId);

      const hasBankAcc = Boolean((project.bankAccountNumber || '').trim());
      el.bankNameDisplay.textContent = project.bankName || 'พร้อมเพย์';
      el.bankAccountLabel.textContent = hasBankAcc ? 'เลขบัญชี' : 'พร้อมเพย์';
      el.bankAccountDisplay.textContent = hasBankAcc
        ? project.bankAccountNumber.trim()
        : window.PromptPay.formatDisplay(project.promptPayId);

      const namePart = supporterName ? ` จาก ${supporterName}` : '';
      currentLineMessage = `แจ้งร่วมสนับสนุน "${project.title}" จำนวน ${formatNumber(amount)} บาท${namePart} (แนบสลิปด้านล่างครับ)`;
      const lineHref = buildLineUrl(project.lineUrl, currentLineMessage);
      el.lineNotifyLink.href = lineHref;
      if (el.lineRetryLink) el.lineRetryLink.href = lineHref;

      // รีเซ็ตกลับไปแสดงหน้า QR ทุกครั้งที่กดสร้างใหม่
      if (el.qrStepContent) el.qrStepContent.style.display = '';
      if (el.qrDoneContent) el.qrDoneContent.style.display = 'none';
      el.qrModalBackdrop.classList.add('show');

      // ส่งข้อมูลชื่อและยอดเข้ารายการรอยืนยันฝั่ง Admin เบื้องหลัง (ไม่หน่วงการแสดง QR)
      const pendingName = supporterName || 'ผู้ไม่ประสงค์ออกนาม';
      const sig = `${project.id}|${pendingName}|${amount}`;
      const now = Date.now();
      const pendingId = 'pend-' + now;
      currentSubmission = {
        id: pendingId,
        projectId: project.id,
        name: pendingName,
        rawName: supporterName,
        amount,
        createdAt: now,
      };
      if (sig !== lastPendingSignature || now - lastPendingAt > 60000) {
        lastPendingSignature = sig;
        lastPendingAt = now;
        saveMyPending(project.id, {
          id: pendingId,
          name: pendingName,
          amount,
          createdAt: now,
        });
        renderMyPendingBanner(project);
        window.DataStore.submitPendingSupporter(project.id, {
          id: pendingId,
          name: pendingName,
          amount,
          time: window.DataStore.formatThaiDateTime(new Date(now)),
        }).catch(() => {});
      }
    } catch (err) {
      showToast(err.message || 'เกิดข้อผิดพลาดในการสร้าง QR Code');
    }
  });

  function showQrDoneView() {
    if (!el.qrStepContent || !el.qrDoneContent) return;
    if (currentSubmission) {
      el.qrDoneHeading.textContent = currentSubmission.rawName
        ? `ขออนุโมทนาบุญครับ ${currentSubmission.rawName}`
        : 'ขออนุโมทนาบุญครับ';
      el.qrDoneSummary.textContent = `ยอดร่วมสนับสนุน ${formatNumber(currentSubmission.amount)} บาท`;
    }
    el.qrStepContent.style.display = 'none';
    el.qrDoneContent.style.display = 'block';
  }

  function closeQrModal() {
    el.qrModalBackdrop.classList.remove('show');
  }

  if (el.lineNotifyLink) {
    el.lineNotifyLink.addEventListener('click', () => {
      showQrDoneView();
    });
  }

  if (el.markDoneBtn) {
    el.markDoneBtn.addEventListener('click', () => {
      showQrDoneView();
    });
  }

  if (el.backToProjectBtn) {
    el.backToProjectBtn.addEventListener('click', () => {
      closeQrModal();
      el.amountInput.value = '';
      el.supporterNameInput.value = '';
      if (activeProject) renderMyPendingBanner(activeProject);
    });
  }

  el.closeQrBtn.addEventListener('click', closeQrModal);
  el.qrModalBackdrop.addEventListener('click', (e) => {
    if (e.target === el.qrModalBackdrop) closeQrModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeQrModal();
  });

  el.downloadQrBtn.addEventListener('click', () => {
    if (!currentQrDataUrl) return;
    const link = document.createElement('a');
    link.href = currentQrDataUrl;
    link.download = `promptpay-${el.amountInput.value || 'qr'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('กำลังบันทึกรูป QR');
  });

  el.copyLineMsgBtn.addEventListener('click', () => {
    if (currentLineMessage) copyToClipboard(currentLineMessage, 'คัดลอกข้อความแจ้งโอนแล้ว');
  });

  el.copyAccountBtn.addEventListener('click', () => {
    if (!activeProject) return;
    const raw = (activeProject.bankAccountNumber || '').trim() || activeProject.promptPayId;
    const cleanNum = window.PromptPay.sanitizeTarget(raw);
    copyToClipboard(cleanNum, `คัดลอกเลข ${cleanNum} แล้ว`);
  });

  function revealApp() {
    if (el.appMain) el.appMain.style.opacity = '1';
    const params = new URLSearchParams(location.search);
    const backBtn = document.getElementById('backToAdminBtn');
    if (backBtn && params.get('from') === 'admin') {
      backBtn.style.display = 'inline-flex';
    }
  }

  async function init() {
    // ถ้า Vercel SSR ส่งข้อมูลโครงการมาพร้อมหน้า HTML แล้ว แสดงผลทันทีไม่ต้องรอโหลด (ไม่กระพริบไปโครงการอื่น)
    if (Array.isArray(window.__INITIAL_PROJECTS__) && window.__INITIAL_PROJECTS__.length > 0) {
      projects = window.__INITIAL_PROJECTS__;
      activeProject = pickActiveProject(projects);
      render();
      revealApp();
      // ดึงข้อมูลสดจาก Google Sheets เบื้องหลังเผื่อมียอดใหม่ล่าสุด
      window.DataStore.fetchProjects()
        .then((fresh) => {
          if (Array.isArray(fresh) && fresh.length > 0) {
            projects = fresh;
            activeProject = pickActiveProject(projects);
            render();
          }
        })
        .catch(() => {});
      return;
    }

    try {
      projects = await window.DataStore.fetchProjects();
      activeProject = pickActiveProject(projects);
      render();
    } catch (err) {
      showToast(err.message || 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      revealApp();
    }
  }

  window.addEventListener('hashchange', () => {
    activeProject = pickActiveProject(projects);
    render();
  });

  init();
})();
