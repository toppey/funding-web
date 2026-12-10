(function () {
  const PIN_SESSION_KEY = 'funding_admin_pin';
  let projects = [];
  let activeProjectId = '';
  let pendingArtworkFile = null;
  let pendingArtworkCleared = false;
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
    supporterCount: document.getElementById('supporterCount'),
    supporterList: document.getElementById('supporterList'),

    configForm: document.getElementById('configForm'),
    cfgArtworkFile: document.getElementById('cfgArtworkFile'),
    artworkThumb: document.getElementById('artworkThumb'),
    artworkStatusText: document.getElementById('artworkStatusText'),
    clearArtworkBtn: document.getElementById('clearArtworkBtn'),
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

  function getActiveProject() {
    if (!projects.length) return null;
    const found = projects.find((p) => p.id === activeProjectId);
    if (found) return found;
    activeProjectId = projects[0].id;
    return projects[0];
  }

  function buildPublicUrl(projectId) {
    const base = location.href.replace(/admin\.html.*$/, 'index.html');
    return `${base}?p=${encodeURIComponent(projectId)}`;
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

    const publicUrl = buildPublicUrl(project.id);
    el.shareUrlInput.value = publicUrl;
    el.openPublicBtn.href = publicUrl;

    el.projectSelect.innerHTML = projects
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${p.id === project.id ? 'selected' : ''}>${escapeHtml(p.title)} (${formatNumber(p.targetAmount)} ฿)</option>`
      )
      .join('');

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
            <div>
              <div class="supporter-name">${escapeHtml(s.name)}</div>
              <div class="supporter-time">${escapeHtml(s.time)}</div>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="supporter-amount">+${formatNumber(s.amount)} ฿</span>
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

    el.deleteProjectBtn.disabled = projects.length <= 1;
    el.deleteProjectBtn.style.opacity = projects.length <= 1 ? '0.45' : '1';
  }

  async function loadAll() {
    projects = await window.DataStore.fetchProjects();
    if (!activeProjectId && projects.length > 0) {
      activeProjectId = projects[0].id;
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
    pendingArtworkFile = null;
    pendingArtworkCleared = false;
    el.cfgArtworkFile.value = '';
    render();
  });

  el.copyShareUrlBtn.addEventListener('click', () => {
    const text = el.shareUrlInput.value;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('คัดลอกลิงก์สำหรับส่งใน LINE แล้ว'));
    } else {
      el.shareUrlInput.select();
      document.execCommand('copy');
      showToast('คัดลอกลิงก์แล้ว');
    }
  });

  el.newProjectBtn.addEventListener('click', async () => {
    const current = getActiveProject() || {};
    const newProj = {
      id: 'proj-' + Date.now(),
      title: `โครงการใหม่ #${projects.length + 1}`,
      targetAmount: 5000,
      artworkUrl: '',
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
      pendingArtworkFile = null;
      pendingArtworkCleared = false;
      el.cfgArtworkFile.value = '';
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

  el.addSupporterForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const project = getActiveProject();
    if (!project) return;
    const name = el.adminSupporterName.value.trim();
    const amount = Number(el.adminSupporterAmount.value);
    if (!name || !Number.isFinite(amount) || amount <= 0) return;

    const now = new Date();
    const timeStr = `${now.getDate()}/${now.getMonth() + 1} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    el.addSupporterSubmitBtn.disabled = true;
    el.addSupporterSubmitBtn.textContent = 'กำลังบันทึก...';
    try {
      projects = await window.DataStore.addSupporter(
        project.id,
        { id: String(Date.now()), name, amount, time: timeStr },
        adminPin
      );
      el.adminSupporterName.value = '';
      el.adminSupporterAmount.value = '';
      render();
      showToast(`บันทึกยอด ${formatNumber(amount)} บาท เรียบร้อย`);
    } catch (err) {
      showToast(err.message || 'บันทึกไม่สำเร็จ');
    } finally {
      el.addSupporterSubmitBtn.disabled = false;
      el.addSupporterSubmitBtn.textContent = 'บันทึกยอดเข้าโครงการนี้';
    }
  });

  el.supporterList.addEventListener('click', async (e) => {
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

      const updated = {
        ...project,
        title: el.cfgTitle.value.trim() || project.title,
        targetAmount: Math.max(1, Number(el.cfgTarget.value) || 1000),
        artworkUrl,
        promptPayId: el.cfgPromptPay.value.trim(),
        accountName: el.cfgAccountName.value.trim() || '-',
        bankName: el.cfgBankName.value.trim(),
        bankAccountNumber: el.cfgBankAccount.value.trim(),
        lineUrl: el.cfgLineUrl.value.trim(),
      };

      projects = await window.DataStore.saveProject(updated, adminPin);
      pendingArtworkFile = null;
      pendingArtworkCleared = false;
      el.cfgArtworkFile.value = '';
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
