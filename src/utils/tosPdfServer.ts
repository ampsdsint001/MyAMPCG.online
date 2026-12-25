import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  SITE_AND_TECH_AGREEMENTS,
  TOS_AGREEMENT_VERSION,
  TOS_DISPLAY_HOST,
  TOS_HELPDESK_EMAIL,
  TOS_PORTAL_URL,
} from './tosAgreement';

export interface TosAgreementPdfPayload {
  agreementId: string;
  status: 'pending' | 'signed';
  recipientName: string;
  recipientEmail: string;
  organization?: string;
  ticketId?: string;
  createdAt: string;
  signUrl?: string;
  signerTitle?: string;
  signedAt?: string;
  verificationId?: string;
  sha256Hash?: string;
  typedSignature?: string;
  signatureDataUrl?: string;
  acceptedTosReview?: boolean;
  acceptedSiteAgreement?: boolean;
  acceptedTechAgreement?: boolean;
  ccRecipients: string[];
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
  const words = toWinAnsi(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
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

export async function generateTosAgreementPdfBytes(
  payload: TosAgreementPdfPayload
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;

  const dark = rgb(0.06, 0.09, 0.16);
  const slate = rgb(0.28, 0.34, 0.42);
  const muted = rgb(0.45, 0.51, 0.59);
  const accent = rgb(0.08, 0.35, 0.65);
  const emerald = rgb(0.02, 0.47, 0.34);
  const amber = rgb(0.65, 0.38, 0.02);
  const border = rgb(0.84, 0.87, 0.91);
  const bgLight = rgb(0.96, 0.97, 0.99);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const addFooter = (p: typeof page, num: number, total: number) => {
    p.drawLine({
      start: { x: margin, y: 36 },
      end: { x: pageWidth - margin, y: 36 },
      thickness: 0.6,
      color: border,
    });
    p.drawText(
      toWinAnsi(`${TOS_DISPLAY_HOST} | Site & Tech Portal Agreements v${TOS_AGREEMENT_VERSION} | ID: ${payload.agreementId}`),
      { x: margin, y: 23, size: 7.5, font: fontRegular, color: muted }
    );
    p.drawText(`Page ${num} of ${total}`, {
      x: pageWidth - margin - 48,
      y: 23,
      size: 7.5,
      font: fontBold,
      color: muted,
    });
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  // Top Banner
  page.drawRectangle({
    x: margin,
    y: y - 74,
    width: contentWidth,
    height: 74,
    color: dark,
  });
  page.drawText('AMP PORTAL ACCESS AGREEMENT PACKAGE', {
    x: margin + 16,
    y: y - 24,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    toWinAnsi(`Terms of Service (${TOS_DISPLAY_HOST})  *  Site Access & Technical Security Agreements`),
    { x: margin + 16, y: y - 42, size: 9, font: fontRegular, color: rgb(0.8, 0.87, 0.96) }
  );
  page.drawText(
    toWinAnsi(
      payload.status === 'signed'
        ? `STATUS: EXECUTED & SIGNED   |   VERSION: ${TOS_AGREEMENT_VERSION}`
        : `STATUS: REVIEW & SIGNATURE REQUIRED   |   VERSION: ${TOS_AGREEMENT_VERSION}`
    ),
    {
      x: margin + 16,
      y: y - 60,
      size: 8.5,
      font: fontBold,
      color: payload.status === 'signed' ? rgb(0.45, 0.95, 0.72) : rgb(0.99, 0.83, 0.35),
    }
  );
  y -= 92;

  // Metadata Box
  const metaRows: Array<[string, string]> = [
    ['Agreement ID', payload.agreementId],
    ['Terms Reference', `${TOS_DISPLAY_HOST} (${TOS_PORTAL_URL})`],
    ['Invited / Signer', `${payload.recipientName || 'Authorized User'} <${payload.recipientEmail}>`],
    ['Organization', payload.organization || 'Not specified'],
    ['Linked Ticket', payload.ticketId ? `#${payload.ticketId}` : 'Standalone Portal Invite'],
    ['CC Distribution', payload.ccRecipients.join(', ')],
    ['Issued (UTC)', new Date(payload.createdAt).toUTCString()],
  ];

  const metaHeight = metaRows.length * 15 + 16;
  page.drawRectangle({
    x: margin,
    y: y - metaHeight,
    width: contentWidth,
    height: metaHeight,
    color: bgLight,
    borderColor: border,
    borderWidth: 0.8,
  });

  let my = y - 16;
  for (const [label, val] of metaRows) {
    page.drawText(toWinAnsi(`${label}:`), {
      x: margin + 12,
      y: my,
      size: 8.5,
      font: fontBold,
      color: slate,
    });
    page.drawText(toWinAnsi(val).slice(0, 82), {
      x: margin + 115,
      y: my,
      size: 8.5,
      font: fontRegular,
      color: dark,
    });
    my -= 15;
  }
  y -= metaHeight + 18;

  // Agreement Sections
  for (const section of SITE_AND_TECH_AGREEMENTS) {
    ensureSpace(58);
    page.drawRectangle({
      x: margin,
      y: y - 28,
      width: contentWidth,
      height: 28,
      color: rgb(0.93, 0.96, 1),
      borderColor: rgb(0.75, 0.84, 0.95),
      borderWidth: 0.6,
    });
    page.drawText(toWinAnsi(section.title), {
      x: margin + 10,
      y: y - 12,
      size: 10,
      font: fontBold,
      color: accent,
    });
    page.drawText(toWinAnsi(section.subtitle), {
      x: margin + 10,
      y: y - 23,
      size: 7.5,
      font: fontItalic,
      color: slate,
    });
    y -= 40;

    for (const clause of section.clauses) {
      const bodyLines = wrapText(clause.body, 98);
      const blockHeight = 14 + bodyLines.length * 11.5 + 8;
      ensureSpace(blockHeight);
      page.drawText(toWinAnsi(`${clause.number}  ${clause.heading}`), {
        x: margin + 4,
        y,
        size: 9,
        font: fontBold,
        color: dark,
      });
      y -= 13;
      for (const line of bodyLines) {
        page.drawText(line, {
          x: margin + 14,
          y,
          size: 8.4,
          font: fontRegular,
          color: slate,
        });
        y -= 11.5;
      }
      y -= 7;
    }
    y -= 8;
  }

  // Signature & Verification Execution Block
  ensureSpace(230);
  page.drawRectangle({
    x: margin,
    y: y - 24,
    width: contentWidth,
    height: 24,
    color: payload.status === 'signed' ? emerald : amber,
  });
  page.drawText(
    payload.status === 'signed'
      ? 'EXECUTION RECORD & ELECTRONIC SIGNATURE CERTIFICATE'
      : 'SIGNATURE & ACCEPTANCE FORM (REVIEW REQUIRED)',
    { x: margin + 12, y: y - 16, size: 9.5, font: fontBold, color: rgb(1, 1, 1) }
  );
  y -= 36;

  const boxHeight = 178;
  page.drawRectangle({
    x: margin,
    y: y - boxHeight,
    width: contentWidth,
    height: boxHeight,
    color: rgb(1, 1, 1),
    borderColor: border,
    borderWidth: 1,
  });

  const checkMark = (ok?: boolean) => (ok ? '[X]' : '[ ]');
  let sy = y - 18;
  const checks = [
    `${checkMark(payload.acceptedTosReview)} I have reviewed the Terms of Service at ${TOS_DISPLAY_HOST}.`,
    `${checkMark(payload.acceptedSiteAgreement)} I accept Part I: Site Access & Portal Use Agreement.`,
    `${checkMark(payload.acceptedTechAgreement)} I accept Part II: Technical Integration & Security Agreement.`,
  ];
  for (const line of checks) {
    page.drawText(toWinAnsi(line), {
      x: margin + 14,
      y: sy,
      size: 8.5,
      font: fontBold,
      color: dark,
    });
    sy -= 14;
  }

  sy -= 6;
  page.drawText('Electronic Signature:', {
    x: margin + 14,
    y: sy,
    size: 8.5,
    font: fontBold,
    color: slate,
  });

  const sigAreaX = margin + 14;
  const sigAreaY = sy - 54;
  const sigAreaW = 250;
  const sigAreaH = 46;
  page.drawRectangle({
    x: sigAreaX,
    y: sigAreaY,
    width: sigAreaW,
    height: sigAreaH,
    color: bgLight,
    borderColor: border,
    borderWidth: 0.7,
  });

  const pngBytes = parsePngDataUrl(payload.signatureDataUrl);
  if (pngBytes) {
    try {
      const embedded = await pdfDoc.embedPng(pngBytes);
      const dims = embedded.scaleToFit(sigAreaW - 14, sigAreaH - 8);
      page.drawImage(embedded, {
        x: sigAreaX + 7,
        y: sigAreaY + (sigAreaH - dims.height) / 2,
        width: dims.width,
        height: dims.height,
      });
    } catch {
      if (payload.typedSignature) {
        page.drawText(toWinAnsi(payload.typedSignature), {
          x: sigAreaX + 10,
          y: sigAreaY + 17,
          size: 16,
          font: fontItalic,
          color: dark,
        });
      }
    }
  } else if (payload.typedSignature) {
    page.drawText(toWinAnsi(payload.typedSignature), {
      x: sigAreaX + 10,
      y: sigAreaY + 17,
      size: 16,
      font: fontItalic,
      color: dark,
    });
  } else {
    page.drawText('Sign online at the link provided in your invitation.', {
      x: sigAreaX + 10,
      y: sigAreaY + 19,
      size: 8,
      font: fontItalic,
      color: muted,
    });
  }

  // Right-hand signer metadata
  const rx = margin + 280;
  let ry = sy - 4;
  const rightRows: Array<[string, string]> = [
    ['Signer Name', payload.recipientName || '________________________'],
    ['Title / Role', payload.signerTitle || 'Authorized Representative'],
    ['Signer Email', payload.recipientEmail || '________________________'],
    ['Date Signed', payload.signedAt ? new Date(payload.signedAt).toUTCString() : 'Pending Signature'],
    ['Verification ID', payload.verificationId || 'Issued upon execution'],
  ];
  for (const [label, value] of rightRows) {
    page.drawText(`${label}:`, { x: rx, y: ry, size: 7.5, font: fontBold, color: muted });
    page.drawText(toWinAnsi(value).slice(0, 40), { x: rx, y: ry - 9.5, size: 8, font: fontRegular, color: dark });
    ry -= 21;
  }

  const bottomY = y - boxHeight + 18;
  page.drawText(
    toWinAnsi(
      payload.sha256Hash
        ? `SHA-256 Digest: ${payload.sha256Hash}`
        : `Complete online review & signing to generate Verification ID, SHA-256 digest, and automatic CC to ${TOS_HELPDESK_EMAIL}.`
    ),
    { x: margin + 14, y: bottomY, size: 7.2, font: fontRegular, color: muted }
  );

  // Page numbers & footers
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => addFooter(p, idx + 1, pages.length));

  return pdfDoc.save();
}
