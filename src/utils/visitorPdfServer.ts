import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  VISITOR_HELPDESK_EMAIL,
  VISITOR_ORG_NAME,
  VISITOR_ORG_TAGLINE,
  VisitorRegistrationConfig,
} from './visitorRegistration';

export interface VisitorRegistrationPdfPayload {
  registrationId: string;
  status: 'pending' | 'signed';
  fullName: string;
  email: string;
  phone?: string;
  organization?: string;
  purposeOfVisit?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  signedAt?: string;
  verificationId?: string;
  sha256Hash?: string;
  signatureDataUrl?: string;
  acceptedTerms?: boolean;
  acceptedAccuracy?: boolean;
  acceptedEsign?: boolean;
  config: VisitorRegistrationConfig;
}

function toWinAnsi(value?: string): string {
  return String(value || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .trim();
}

function wrapText(text: string, maxChars: number): string[] {
  const paragraphs = String(text || '').split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const clean = toWinAnsi(para);
    if (!clean) {
      lines.push('');
      continue;
    }
    const words = clean.split(/\s+/).filter(Boolean);
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function parsePngDataUrl(dataUrl?: string): Uint8Array | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  try {
    return Uint8Array.from(Buffer.from(match[1], 'base64'));
  } catch {
    return null;
  }
}

export async function generateVisitorRegistrationPdfBytes(
  payload: VisitorRegistrationPdfPayload
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 46;
  const contentWidth = pageWidth - margin * 2;

  const navy = rgb(0.03, 0.16, 0.30);
  const slate = rgb(0.26, 0.33, 0.42);
  const muted = rgb(0.45, 0.51, 0.59);
  const green = rgb(0.11, 0.49, 0.25);
  const amber = rgb(0.68, 0.39, 0.04);
  const border = rgb(0.82, 0.86, 0.91);
  const bgLight = rgb(0.96, 0.98, 0.99);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  // Header with embedded AMPCG Foundation logo
  const headerH = 82;
  page.drawRectangle({
    x: margin,
    y: y - headerH,
    width: contentWidth,
    height: headerH,
    color: rgb(1, 1, 1),
    borderColor: navy,
    borderWidth: 1.8,
  });

  let logoDrawn = false;
  try {
    const candidatePaths = [
      path.join(process.cwd(), 'dist', 'assets', 'aistudio', 'ampcgfoundationlogo__2__09cd7e40.png'),
      path.join(process.cwd(), 'public', 'assets', 'aistudio', 'ampcgfoundationlogo__2__09cd7e40.png'),
    ];
    const logoPath = candidatePaths.find((p) => fs.existsSync(p));
    if (logoPath) {
      const logoBytes = fs.readFileSync(logoPath);
      const logoImg = await pdfDoc.embedPng(logoBytes);
      const dims = logoImg.scaleToFit(148, 66);
      page.drawImage(logoImg, {
        x: margin + 10,
        y: y - headerH + (headerH - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
      logoDrawn = true;
    }
  } catch {
    logoDrawn = false;
  }

  const textX = logoDrawn ? margin + 170 : margin + 16;
  page.drawText(toWinAnsi(payload.config.title || 'Visitor Registration & Agreement').slice(0, 48), {
    x: textX,
    y: y - 26,
    size: 11.5,
    font: fontBold,
    color: navy,
  });
  page.drawText(toWinAnsi(`${VISITOR_ORG_NAME} - ${VISITOR_ORG_TAGLINE}`), {
    x: textX,
    y: y - 43,
    size: 8.8,
    font: fontRegular,
    color: slate,
  });
  page.drawText(
    toWinAnsi(
      payload.status === 'signed'
        ? `STATUS: REGISTERED & SIGNED  |  VERSION ${payload.config.version || '1.0'}`
        : `STATUS: SIGNATURE REQUIRED  |  VERSION ${payload.config.version || '1.0'}`
    ),
    {
      x: textX,
      y: y - 62,
      size: 8.2,
      font: fontBold,
      color: payload.status === 'signed' ? green : amber,
    }
  );
  y -= headerH + 16;

  // Visitor Registration Details Box
  const metaRows: Array<[string, string]> = [
    ['Registration ID', payload.registrationId],
    ['Full Name', payload.fullName || 'Not provided'],
    ['Email Address', payload.email || 'Not provided'],
    ['Phone Number', payload.phone || 'Not provided'],
    ['Organization / Affiliation', payload.organization || 'Individual / Not specified'],
    ['Purpose of Visit', payload.purposeOfVisit || 'General Community Support'],
  ];
  if (payload.address) metaRows.push(['Address / Location', payload.address]);
  if (payload.notes) metaRows.push(['Additional Notes', payload.notes]);
  metaRows.push(['Submitted (UTC)', new Date(payload.signedAt || payload.createdAt).toUTCString()]);

  const metaH = metaRows.length * 14.5 + 24;
  ensureSpace(metaH);
  page.drawRectangle({
    x: margin,
    y: y - metaH,
    width: contentWidth,
    height: metaH,
    color: bgLight,
    borderColor: border,
    borderWidth: 0.9,
  });
  page.drawText('VISITOR REGISTRATION DETAILS', {
    x: margin + 12,
    y: y - 14,
    size: 8.5,
    font: fontBold,
    color: navy,
  });
  let my = y - 30;
  for (const [label, val] of metaRows) {
    page.drawText(toWinAnsi(`${label}:`), {
      x: margin + 12,
      y: my,
      size: 8.2,
      font: fontBold,
      color: slate,
    });
    page.drawText(toWinAnsi(val).slice(0, 74), {
      x: margin + 148,
      y: my,
      size: 8.2,
      font: fontRegular,
      color: rgb(0.08, 0.12, 0.18),
    });
    my -= 14.5;
  }
  y -= metaH + 16;

  // Agreement Intro & Clauses
  if (payload.config.introText) {
    const introLines = wrapText(payload.config.introText, 96);
    ensureSpace(introLines.length * 11.5 + 16);
    for (const line of introLines) {
      page.drawText(line, { x: margin, y, size: 8.4, font: fontItalic, color: slate });
      y -= 11.5;
    }
    y -= 8;
  }

  ensureSpace(26);
  page.drawRectangle({
    x: margin,
    y: y - 22,
    width: contentWidth,
    height: 22,
    color: navy,
  });
  page.drawText('AGREEMENT TERMS & VISITOR ACKNOWLEDGMENTS', {
    x: margin + 10,
    y: y - 14.5,
    size: 8.8,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  y -= 34;

  const customText = (payload.config.customDocumentText || '').trim();
  if (customText) {
    const lines = wrapText(customText, 98);
    for (const line of lines) {
      ensureSpace(14);
      if (line) {
        page.drawText(line, { x: margin + 4, y, size: 8.3, font: fontRegular, color: slate });
      }
      y -= 11.5;
    }
    y -= 10;
  } else {
    for (const clause of payload.config.clauses || []) {
      const bodyLines = wrapText(clause.body, 96);
      ensureSpace(16 + bodyLines.length * 11.2 + 8);
      page.drawText(toWinAnsi(`${clause.number} ${clause.heading}`), {
        x: margin + 4,
        y,
        size: 8.8,
        font: fontBold,
        color: navy,
      });
      y -= 12.5;
      for (const line of bodyLines) {
        page.drawText(line, { x: margin + 12, y, size: 8.2, font: fontRegular, color: slate });
        y -= 11.2;
      }
      y -= 7;
    }
  }

  // Execution & Handwritten Signature Block
  ensureSpace(205);
  page.drawRectangle({
    x: margin,
    y: y - 22,
    width: contentWidth,
    height: 22,
    color: payload.status === 'signed' ? green : amber,
  });
  page.drawText(
    payload.status === 'signed'
      ? 'ELECTRONIC SIGNATURE & VERIFICATION RECORD'
      : 'SIGNATURE & AGREEMENT ACKNOWLEDGMENT (PENDING)',
    { x: margin + 10, y: y - 14.5, size: 8.8, font: fontBold, color: rgb(1, 1, 1) }
  );
  y -= 32;

  const boxH = 166;
  page.drawRectangle({
    x: margin,
    y: y - boxH,
    width: contentWidth,
    height: boxH,
    color: rgb(1, 1, 1),
    borderColor: border,
    borderWidth: 1,
  });

  const mark = (ok?: boolean) => (ok ? '[X]' : '[ ]');
  let sy = y - 16;
  const checks = [
    `${mark(payload.acceptedTerms)} I have read, understood, and agree to all terms above.`,
    `${mark(payload.acceptedAccuracy)} I certify that my registration details are accurate and complete.`,
    `${mark(payload.acceptedEsign)} I consent to sign this agreement electronically with my drawn signature.`,
  ];
  for (const c of checks) {
    page.drawText(toWinAnsi(c), { x: margin + 12, y: sy, size: 8.2, font: fontBold, color: navy });
    sy -= 13.5;
  }

  sy -= 6;
  page.drawText('Handwritten Electronic Signature:', {
    x: margin + 12,
    y: sy,
    size: 8.1,
    font: fontBold,
    color: slate,
  });
  const sigX = margin + 12;
  const sigY = sy - 54;
  const sigW = 248;
  const sigH = 46;
  page.drawRectangle({
    x: sigX,
    y: sigY,
    width: sigW,
    height: sigH,
    color: bgLight,
    borderColor: border,
    borderWidth: 0.7,
  });

  const pngBytes = parsePngDataUrl(payload.signatureDataUrl);
  if (pngBytes) {
    try {
      const sigImg = await pdfDoc.embedPng(pngBytes);
      const dims = sigImg.scaleToFit(sigW - 14, sigH - 8);
      page.drawImage(sigImg, {
        x: sigX + 7,
        y: sigY + (sigH - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
    } catch {
      page.drawText('Signature image unavailable.', { x: sigX + 10, y: sigY + 19, size: 8, font: fontItalic, color: muted });
    }
  } else {
    page.drawText('Pending drawn handwritten signature.', { x: sigX + 10, y: sigY + 19, size: 8, font: fontItalic, color: muted });
  }

  const rx = margin + 278;
  let ry = sy - 4;
  const metaRight: Array<[string, string]> = [
    ['Signed By', payload.fullName || '_______________________'],
    ['Email', payload.email || '_______________________'],
    ['Date Signed (UTC)', payload.signedAt ? new Date(payload.signedAt).toUTCString() : 'Pending'],
    ['Verification ID', payload.verificationId || 'Issued on submit'],
  ];
  for (const [label, value] of metaRight) {
    page.drawText(`${label}:`, { x: rx, y: ry, size: 7.4, font: fontBold, color: muted });
    page.drawText(toWinAnsi(value).slice(0, 42), { x: rx, y: ry - 9.5, size: 7.9, font: fontRegular, color: navy });
    ry -= 22;
  }

  page.drawText(
    toWinAnsi(
      payload.sha256Hash
        ? `SHA-256 Digest: ${payload.sha256Hash}`
        : `Questions? Contact ${VISITOR_HELPDESK_EMAIL}`
    ),
    { x: margin + 12, y: y - boxH + 14, size: 7, font: fontRegular, color: muted }
  );

  // Footers
  const pages = pdfDoc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: margin, y: 34 }, end: { x: pageWidth - margin, y: 34 }, thickness: 0.6, color: border });
    p.drawText(
      toWinAnsi(`${VISITOR_ORG_NAME} | Visitor Registration Receipt | ID: ${payload.registrationId}`),
      { x: margin, y: 22, size: 7.2, font: fontRegular, color: muted }
    );
    p.drawText(`Page ${i + 1} of ${pages.length}`, {
      x: pageWidth - margin - 46,
      y: 22,
      size: 7.2,
      font: fontBold,
      color: muted,
    });
  });

  return pdfDoc.save();
}
