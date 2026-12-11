const fs = require('fs');
const path = require('path');

const GAS_API_URL =
  'https://script.google.com/macros/s/AKfycbwqJJuVFAKnXHwTXFjEmBN0NsiucWFpiULWFiFOiBdFowkiFumEyBQm2fQLzWkBUB36/exec';

let cachedProjects = [];
let cachedAt = 0;
const MEMORY_TTL_MS = 30 * 1000;

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatNum(n) {
  return Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
}

async function fetchOnce(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(`${GAS_API_URL}?action=getData&t=${Date.now()}`, {
      signal: controller.signal,
      redirect: 'follow',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data.projects) && data.projects.length > 0) {
      return data.projects;
    }
    return null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getProjects() {
  const now = Date.now();
  if (cachedProjects.length > 0 && now - cachedAt < MEMORY_TTL_MS) {
    return cachedProjects;
  }

  // ลองดึงจาก Google Sheets สูงสุด 2 ครั้ง (กันกรณี Apps Script ตื่นช้า)
  let fresh = await fetchOnce(6000);
  if (!fresh) {
    fresh = await fetchOnce(6000);
  }

  if (fresh) {
    cachedProjects = fresh;
    cachedAt = Date.now();
    return cachedProjects;
  }

  // ถ้าดึงรอบนี้ไม่ทัน ให้ใช้แคชเดิมในหน่วยความจำแทน (ไม่ส่งหน้าเปล่าออกไป)
  return cachedProjects;
}

module.exports = async function handler(req, res) {
  const htmlPath = path.join(process.cwd(), 'template.html');
  let html = fs.readFileSync(htmlPath, 'utf8');

  const proto = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const origin = host ? `${proto}://${host}` : '';
  const fullUrl = origin ? `${origin}${req.url || '/'}` : '';

  const requestedId = String((req.query && req.query.p) || '').trim();
  const projects = await getProjects();

  let project = null;
  if (projects.length > 0) {
    project = requestedId
      ? projects.find((p) => String(p.id) === requestedId) || projects[0]
      : projects[0];
  }

  let ogTitle = 'ร่วมสนับสนุนโครงการ';
  let ogDesc = 'คลิกดูยอดที่ยังขาด และสร้าง QR พร้อมเพย์เพื่อร่วมสนับสนุนได้ทันที';
  let ogImage = '';
  let isSquarePreview = false;

  if (project) {
    const target = Math.max(1, Number(project.targetAmount) || 0);
    const raised = (project.supporters || []).reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const remaining = Math.max(0, target - raised);

    ogTitle = `ร่วมสนับสนุน ${project.title}`;
    ogDesc =
      remaining === 0
        ? `ครบเป้าหมาย ${formatNum(target)} บาทแล้ว! ขอบคุณผู้ร่วมสนับสนุนทุกท่าน`
        : `เป้าหมาย ${formatNum(target)} บาท • ขาดอีก ${formatNum(remaining)} บาท คลิกเพื่อร่วมสนับสนุนผ่านพร้อมเพย์`;

    const rawPreview = String(project.previewImageUrl || '').trim();
    const rawArt = rawPreview || String(project.artworkUrl || '').trim();
    isSquarePreview = Boolean(rawPreview);
    if (rawArt) {
      if (/^https?:\/\/lh3\.googleusercontent\.com\/d\/[^=?]+$/i.test(rawArt)) {
        ogImage = `${rawArt}=w1080`;
      } else if (/^https?:\/\//i.test(rawArt)) {
        ogImage = rawArt;
      } else if (origin && !rawArt.startsWith('data:')) {
        ogImage = `${origin}/${rawArt.replace(/^\/+/, '')}`;
      }
    }
  }

  const ogTags = [
    `<title>${escapeAttr(ogTitle)}</title>`,
    `<meta property="og:title" content="${escapeAttr(ogTitle)}" />`,
    `<meta property="og:description" content="${escapeAttr(ogDesc)}" />`,
    `<meta property="og:type" content="website" />`,
    fullUrl ? `<meta property="og:url" content="${escapeAttr(fullUrl)}" />` : '',
    ogImage ? `<meta property="og:image" content="${escapeAttr(ogImage)}" />` : '',
    ogImage && isSquarePreview ? `<meta property="og:image:width" content="1080" />` : '',
    ogImage && isSquarePreview ? `<meta property="og:image:height" content="1080" />` : '',
    ogImage ? `<meta name="twitter:card" content="summary_large_image" />` : '',
  ]
    .filter(Boolean)
    .join('\n  ');

  html = html.replace(/<!-- OG_TAGS_START -->[\s\S]*?<!-- OG_TAGS_END -->/, ogTags);

  if (projects.length > 0) {
    const safeJson = JSON.stringify(projects).replace(/</g, '\\u003c');
    html = html.replace(
      '<!-- INITIAL_DATA_SCRIPT -->',
      `<script>window.__INITIAL_PROJECTS__ = ${safeJson};</script>`
    );
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  } else {
    // ห้ามแคชกรณีดึงข้อมูลจาก Google Sheets ไม่สำเร็จ
    res.setHeader('Cache-Control', 'no-store');
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
};
