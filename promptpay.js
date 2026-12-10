/**
 * Thai PromptPay EMVCo QR Code Payload Generator
 * Supports 10-digit Mobile Number, 13-digit National/Tax ID, and 15-digit e-Wallet ID.
 */

function crc16ccitt(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag, value) {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

function sanitizeTarget(rawTarget) {
  return String(rawTarget || '').replace(/[^0-9]/g, '');
}

function formatPromptPayAccount(digits) {
  if (digits.length === 15) {
    // e-Wallet ID
    return tlv('03', digits);
  }
  if (digits.length === 13) {
    // National ID / Tax ID
    return tlv('02', digits);
  }
  if (digits.length === 10 && digits.startsWith('0')) {
    // Thai Mobile Number: 0812345678 -> 0066812345678
    return tlv('01', '0066' + digits.slice(1));
  }
  if (digits.length === 11 && digits.startsWith('66')) {
    return tlv('01', '00' + digits);
  }
  throw new Error('กรุณากรอกเบอร์พร้อมเพย์ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก');
}

function generatePromptPayPayload(target, amount) {
  const digits = sanitizeTarget(target);
  const accountSubTag = formatPromptPayAccount(digits);

  const aid = tlv('00', 'A000000677010111');
  const merchantInfo = tlv('29', aid + accountSubTag);

  const parsedAmount = Number(amount);
  const hasAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;

  const parts = [
    tlv('00', '01'),                         // Payload Format Indicator
    tlv('01', hasAmount ? '12' : '11'),      // 12 = Dynamic QR, 11 = Static QR
    merchantInfo,                            // Merchant Account Info (PromptPay)
    tlv('58', 'TH'),                         // Country Code
    tlv('53', '764'),                        // Currency Code (THB)
  ];

  if (hasAmount) {
    parts.push(tlv('54', parsedAmount.toFixed(2)));
  }

  const payloadWithoutCrc = parts.join('') + '6304';
  const crc = crc16ccitt(payloadWithoutCrc);
  return payloadWithoutCrc + crc;
}

function formatPromptPayDisplay(rawTarget) {
  const d = sanitizeTarget(rawTarget);
  if (d.length === 10) {
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  }
  if (d.length === 13) {
    return `${d.slice(0, 1)}-${d.slice(1, 5)}-${d.slice(5, 10)}-${d.slice(10, 12)}-${d.slice(12)}`;
  }
  return rawTarget || '-';
}

window.PromptPay = {
  generatePayload: generatePromptPayPayload,
  formatDisplay: formatPromptPayDisplay,
  sanitizeTarget: sanitizeTarget,
};
