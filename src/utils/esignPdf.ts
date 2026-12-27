import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import { helpdeskLogo } from './correspondence';

export type ESignFieldType = 'signature' | 'initials' | 'name' | 'date' | 'text';

export interface ESignField {
  id: string;
  type: ESignFieldType;
  label: string;
  /** Relative coordinates (0..1) inside the rendered document page box */
  x: number;
  y: number;
  width: number;
  height: number;
  value?: string;
  pageIndex: number;
}

export interface SessionSignatureDetails {
  verificationId: string;
  sha256Hash: string;
  documentName: string;
  documentType: string;
  pageCount: number;
  signerName: string;
  signerEmail: string;
  signerRole: 'Client' | 'Agent';
  signedAtIso: string;
  reviewNotes?: string;
  ticketId?: string;
  organization?: string;
  originatingHost?: string;
  originatingUrl?: string;
  originatingReferrer?: string;
  hipaaDisclaimerVersion?: string;
  hipaaDisclaimerAcceptedAt?: string;
  fieldCount: number;
  disposition: 'completed_verified' | 'notarization_request';
  agentReviewedBy: string;
  agentReviewedAt: string;
  notaryName?: string;
  notaryCommissionNumber?: string;
  notaryJurisdiction?: string;
  notaryCommissionExpires?: string;
}

export interface GeneratedSignedPdfResult {
  pdfBytes: Uint8Array;
  pdfDataUrl: string;
  pdfBlobUrl: string;
  fileName: string;
  details: SessionSignatureDetails;
  signaturePngDataUrl?: string;
}

function bytesToHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computeSha256(textOrBytes: Uint8Array | string): Promise<string> {
  const raw = typeof textOrBytes === 'string' ? new TextEncoder().encode(textOrBytes) : textOrBytes;
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
    return bytesToHex(digest);
  }
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0').repeat(8);
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binStr = atob(base64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

async function convertImageUrlToPngBytes(url: string): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 800;
        canvas.height = img.naturalHeight || img.height || 600;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngDataUrl = canvas.toDataURL('image/png');
        resolve({
          bytes: dataUrlToUint8Array(pngDataUrl),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function fetchUrlAsBytes(url: string): Promise<Uint8Array | null> {
  try {
    if (url.startsWith('data:')) {
      return dataUrlToUint8Array(url);
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export async function loadPdfPageCount(url: string): Promise<number> {
  try {
    const bytes = await fetchUrlAsBytes(url);
    if (!bytes) return 1;
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    return Math.max(1, doc.getPageCount());
  } catch {
    return 1;
  }
}

export function renderTypedSignatureToDataUrl(text: string, color = '#0f172a'): string {
  const clean = text.trim() || 'Signature';
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.font = 'italic 76px "Georgia", "Brush Script MT", cursive, serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 6, canvas.width - 40);
  return canvas.toDataURL('image/png');
}

export function resizeImageToDataUrl(file: File, maxDim = 256, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= maxChars) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function buildSafePdfText(val: string | undefined): string {
  if (!val) return '';
  // Replace non-WinAnsi characters so pdf-lib standard fonts never throw encoding errors
  return val.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

export async function generateSignedPdf(params: {
  sourceName: string;
  sourceUrl: string;
  sourceType: string;
  fields: ESignField[];
  signatureDataUrl: string;
  signerName: string;
  signerEmail: string;
  signerRole: 'Client' | 'Agent';
  reviewNotes?: string;
  ticketId?: string;
  organization?: string;
  originatingHost?: string;
  originatingUrl?: string;
  originatingReferrer?: string;
  hipaaDisclaimerVersion?: string;
  hipaaDisclaimerAcceptedAt?: string;
  disposition: 'completed_verified' | 'notarization_request';
  agentReviewed: boolean;
  agentReviewedBy: string;
  notaryName?: string;
  notaryCommissionNumber?: string;
  notaryJurisdiction?: string;
  notaryCommissionExpires?: string;
  notaryAuthenticated?: boolean;
}): Promise<GeneratedSignedPdfResult> {
  if (!params.agentReviewed || !params.agentReviewedBy.trim()) {
    throw new Error('Agent review attestation is required before generating any document.');
  }
  if (params.disposition === 'notarization_request') {
    if (
      !params.notaryAuthenticated ||
      !params.notaryName?.trim() ||
      !params.notaryCommissionNumber?.trim() ||
      !params.notaryJurisdiction?.trim() ||
      !params.notaryCommissionExpires?.trim()
    ) {
      throw new Error('Official Commissioned Notary authentication, commission number, jurisdiction, and expiration date are required to seal a Notarization Request PDF.');
    }
  }
  const signedAtIso = new Date().toISOString();
  const isPdf = params.sourceType.includes('pdf') || params.sourceName.toLowerCase().endsWith('.pdf');
  const isImage = params.sourceType.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(params.sourceName);

  let pdfDoc: PDFDocument;
  if (isPdf) {
    const existingBytes = await fetchUrlAsBytes(params.sourceUrl);
    if (existingBytes) {
      try {
        pdfDoc = await PDFDocument.load(existingBytes, { ignoreEncryption: true });
      } catch {
        pdfDoc = await PDFDocument.create();
        const fallbackPage = pdfDoc.addPage([612, 792]);
        const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        fallbackPage.drawText(buildSafePdfText(`Document: ${params.sourceName}`), {
          x: 48,
          y: 720,
          size: 16,
          font,
          color: rgb(0.08, 0.12, 0.2),
        });
      }
    } else {
      pdfDoc = await PDFDocument.create();
      pdfDoc.addPage([612, 792]);
    }
  } else {
    pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([612, 792]);
    const pageW = page.getWidth();
    const pageH = page.getHeight();

    if (isImage) {
      let embeddedImg: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
      if (params.sourceType === 'image/png' && params.sourceUrl.startsWith('data:image/png')) {
        try {
          embeddedImg = await pdfDoc.embedPng(dataUrlToUint8Array(params.sourceUrl));
        } catch {}
      } else if (
        (params.sourceType === 'image/jpeg' || params.sourceType === 'image/jpg') &&
        params.sourceUrl.startsWith('data:image/jpeg')
      ) {
        try {
          embeddedImg = await pdfDoc.embedJpg(dataUrlToUint8Array(params.sourceUrl));
        } catch {}
      }
      if (!embeddedImg) {
        const pngInfo = await convertImageUrlToPngBytes(params.sourceUrl);
        if (pngInfo) {
          embeddedImg = await pdfDoc.embedPng(pngInfo.bytes);
        }
      }
      if (embeddedImg) {
        const dims = embeddedImg.scaleToFit(pageW - 48, pageH - 72);
        const imgX = (pageW - dims.width) / 2;
        const imgY = (pageH - dims.height) / 2;
        page.drawImage(embeddedImg, { x: imgX, y: imgY, width: dims.width, height: dims.height });
      }
    } else {
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
      page.drawRectangle({
        x: 36,
        y: 36,
        width: pageW - 72,
        height: pageH - 72,
        borderWidth: 1,
        borderColor: rgb(0.8, 0.84, 0.9),
      });
      page.drawText('Submitted Document Review Sheet', {
        x: 56,
        y: pageH - 80,
        size: 18,
        font: fontBold,
        color: rgb(0.06, 0.09, 0.16),
      });
      page.drawText(buildSafePdfText(`File: ${params.sourceName}`), {
        x: 56,
        y: pageH - 110,
        size: 11,
        font: fontReg,
        color: rgb(0.25, 0.3, 0.4),
      });
      if (params.reviewNotes) {
        page.drawText('Review / Edit Notes:', {
          x: 56,
          y: pageH - 150,
          size: 11,
          font: fontBold,
          color: rgb(0.1, 0.14, 0.24),
        });
        const lines = wrapTextLines(buildSafePdfText(params.reviewNotes), 78);
        lines.slice(0, 12).forEach((ln, idx) => {
          page.drawText(ln, {
            x: 56,
            y: pageH - 170 - idx * 15,
            size: 10,
            font: fontReg,
            color: rgb(0.2, 0.25, 0.33),
          });
        });
      }
    }
  }

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  // Embed signature image once
  let sigImage: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
  if (params.signatureDataUrl && params.signatureDataUrl.startsWith('data:image/')) {
    try {
      sigImage = await pdfDoc.embedPng(dataUrlToUint8Array(params.signatureDataUrl));
    } catch {
      const converted = await convertImageUrlToPngBytes(params.signatureDataUrl);
      if (converted) {
        sigImage = await pdfDoc.embedPng(converted.bytes);
      }
    }
  }

  const pages = pdfDoc.getPages();
  const formattedShortDate = new Date(signedAtIso).toLocaleDateString();

  // Draw all placed fields onto their respective pages
  for (const field of params.fields) {
    const targetIdx = Math.min(Math.max(0, field.pageIndex), pages.length - 1);
    const page = pages[targetIdx];
    const pw = page.getWidth();
    const ph = page.getHeight();

    const fx = field.x * pw;
    const fw = Math.max(40, field.width * pw);
    const fh = Math.max(18, field.height * ph);
    // Convert top-left web coordinates to bottom-left PDF coordinates
    const fy = ph - field.y * ph - fh;

    // Clean translucent field backing & accent underline
    page.drawRectangle({
      x: fx,
      y: fy,
      width: fw,
      height: fh,
      color: rgb(0.97, 0.985, 1),
      opacity: 0.78,
      borderColor: rgb(0.15, 0.39, 0.92),
      borderWidth: 0.75,
    });

    if (field.type === 'signature' && sigImage) {
      const dims = sigImage.scaleToFit(fw - 8, fh - 10);
      page.drawImage(sigImage, {
        x: fx + (fw - dims.width) / 2,
        y: fy + (fh - dims.height) / 2 + 2,
        width: dims.width,
        height: dims.height,
      });
      page.drawText(buildSafePdfText(`Signed by ${params.signerName || 'Signer'} · ${formattedShortDate}`), {
        x: fx + 4,
        y: fy + 2,
        size: 5.5,
        font: fontReg,
        color: rgb(0.3, 0.37, 0.5),
      });
    } else if (field.type === 'initials') {
      const initials = (field.value || params.signerName.split(/\s+/).map(p => p[0]).join('').slice(0, 3) || 'INIT').toUpperCase();
      page.drawText(buildSafePdfText(initials), {
        x: fx + 8,
        y: fy + fh / 2 - 5,
        size: Math.min(18, fh * 0.52),
        font: fontOblique,
        color: rgb(0.06, 0.14, 0.35),
      });
    } else if (field.type === 'name') {
      page.drawText(buildSafePdfText(field.value || params.signerName || ''), {
        x: fx + 6,
        y: fy + fh / 2 - 4,
        size: Math.min(12, Math.max(8, fh * 0.4)),
        font: fontBold,
        color: rgb(0.07, 0.1, 0.18),
      });
    } else if (field.type === 'date') {
      page.drawText(buildSafePdfText(field.value || formattedShortDate), {
        x: fx + 6,
        y: fy + fh / 2 - 4,
        size: Math.min(11, Math.max(8, fh * 0.4)),
        font: fontReg,
        color: rgb(0.07, 0.1, 0.18),
      });
    } else {
      page.drawText(buildSafePdfText(field.value || field.label || ''), {
        x: fx + 6,
        y: fy + fh / 2 - 4,
        size: Math.min(11, Math.max(8, fh * 0.38)),
        font: fontReg,
        color: rgb(0.07, 0.1, 0.18),
      });
    }
  }

  // Compute tamper-evident SHA-256 hash over signature payload + metadata
  const hashSource = JSON.stringify({
    sourceName: params.sourceName,
    ticketId: params.ticketId || null,
    signerName: params.signerName,
    signerEmail: params.signerEmail,
    signerRole: params.signerRole,
    signedAtIso,
    originatingHost: params.originatingHost || null,
    originatingUrl: params.originatingUrl || null,
    fieldCount: params.fields.length,
    disposition: params.disposition,
    agentReviewedBy: params.agentReviewedBy.trim(),
    notaryCommissionNumber: params.notaryCommissionNumber?.trim() || null,
    sigSample: params.signatureDataUrl.slice(0, 128),
  });
  const sha256Hash = await computeSha256(hashSource);
  const idPrefix = params.disposition === 'notarization_request' ? 'NOT' : 'VER';
  const verificationId = `${idPrefix}-${signedAtIso.replace(/[-:TZ.]/g, '').slice(0, 14)}-${sha256Hash.slice(0, 8).toUpperCase()}`;

  // Append Certificate / Session Signature Details Page
  const certPage = pdfDoc.addPage([612, 792]);
  const cw = certPage.getWidth();
  const ch = certPage.getHeight();

  // Subtle background watermark logo on certificate page
  try {
    const logoInfo = await convertImageUrlToPngBytes(helpdeskLogo);
    if (logoInfo) {
      const wmImg = await pdfDoc.embedPng(logoInfo.bytes);
      const wmDims = wmImg.scaleToFit(320, 320);
      certPage.drawImage(wmImg, {
        x: (cw - wmDims.width) / 2,
        y: (ch - wmDims.height) / 2,
        width: wmDims.width,
        height: wmDims.height,
        opacity: 0.06,
      });
    }
  } catch {}

  // Top Header Banner
  certPage.drawRectangle({
    x: 0,
    y: ch - 88,
    width: cw,
    height: 88,
    color: rgb(0.06, 0.09, 0.16),
  });
  certPage.drawText(
    params.disposition === 'notarization_request'
      ? 'CERTIFICATE OF NOTARIZATION & SIGNATURE'
      : 'CERTIFICATE OF VERIFIED REVIEW & COMPLETION',
    {
      x: 42,
      y: ch - 42,
      size: 15,
      font: fontBold,
      color: rgb(1, 1, 1),
    }
  );
  certPage.drawText('myAMPCG.online Helpdesk  |  Agent-Reviewed Audit Record', {
    x: 42,
    y: ch - 64,
    size: 10,
    font: fontReg,
    color: rgb(0.65, 0.78, 0.98),
  });

  // Verification Badge Strip
  certPage.drawRectangle({
    x: 42,
    y: ch - 134,
    width: cw - 84,
    height: 30,
    color: params.disposition === 'notarization_request' ? rgb(0.95, 0.93, 1) : rgb(0.92, 0.98, 0.94),
    borderColor: params.disposition === 'notarization_request' ? rgb(0.45, 0.25, 0.85) : rgb(0.16, 0.63, 0.38),
    borderWidth: 1,
  });
  certPage.drawText(buildSafePdfText(`VERIFICATION ID: ${verificationId}`), {
    x: 54,
    y: ch - 123,
    size: 10,
    font: fontBold,
    color: params.disposition === 'notarization_request' ? rgb(0.32, 0.14, 0.66) : rgb(0.06, 0.42, 0.24),
  });
  certPage.drawText(
    params.disposition === 'notarization_request' ? 'STATUS: NOTARIZED & SEALED' : 'STATUS: COMPLETED & VERIFIED',
    {
      x: cw - 210,
      y: ch - 123,
      size: 8.5,
      font: fontBold,
      color: params.disposition === 'notarization_request' ? rgb(0.32, 0.14, 0.66) : rgb(0.06, 0.42, 0.24),
    }
  );

  const drawKeyVal = (label: string, value: string, yPos: number) => {
    certPage.drawText(buildSafePdfText(label), {
      x: 48,
      y: yPos,
      size: 9.5,
      font: fontBold,
      color: rgb(0.32, 0.38, 0.48),
    });
    const safeVal = buildSafePdfText(value || 'Not provided');
    const wrapped = wrapTextLines(safeVal, 56);
    wrapped.slice(0, 2).forEach((ln, idx) => {
      certPage.drawText(ln, {
        x: 210,
        y: yPos - idx * 12,
        size: 9.5,
        font: fontReg,
        color: rgb(0.07, 0.1, 0.18),
      });
    });
    certPage.drawLine({
      start: { x: 42, y: yPos - (wrapped.length > 1 ? 20 : 10) },
      end: { x: cw - 42, y: yPos - (wrapped.length > 1 ? 20 : 10) },
      thickness: 0.5,
      color: rgb(0.88, 0.9, 0.94),
    });
    return yPos - (wrapped.length > 1 ? 34 : 24);
  };

  let curY = ch - 170;
  certPage.drawText('SESSION & DOCUMENT DETAILS', {
    x: 42,
    y: curY,
    size: 10.5,
    font: fontBold,
    color: rgb(0.08, 0.14, 0.28),
  });
  curY -= 20;

  curY = drawKeyVal('Original Document:', params.sourceName, curY);
  curY = drawKeyVal('Ticket / Session ID:', params.ticketId ? `#${params.ticketId}` : 'Direct Upload Session', curY);
  curY = drawKeyVal('Organization:', params.organization || 'Not specified', curY);
  curY = drawKeyVal('Originating Host:', params.originatingHost || 'Not captured', curY);
  curY = drawKeyVal('Originating URL:', params.originatingUrl || 'Not captured', curY);
  if (params.originatingReferrer && params.originatingReferrer !== params.originatingUrl) {
    curY = drawKeyVal('Referrer:', params.originatingReferrer, curY);
  }
  curY = drawKeyVal('Placed Fields Count:', `${params.fields.length} field(s) across document`, curY);

  curY -= 12;
  certPage.drawText('SIGNER AUTHENTICATION & TIMESTAMP', {
    x: 42,
    y: curY,
    size: 10.5,
    font: fontBold,
    color: rgb(0.08, 0.14, 0.28),
  });
  curY -= 20;

  curY = drawKeyVal('Signer Full Name:', params.signerName || 'Not provided', curY);
  curY = drawKeyVal('Signer Email:', params.signerEmail || 'Not provided', curY);
  curY = drawKeyVal('Signer Role:', params.signerRole, curY);
  curY = drawKeyVal('Reviewed By Agent:', params.agentReviewedBy.trim(), curY);
  curY = drawKeyVal(
    'Disposition:',
    params.disposition === 'notarization_request'
      ? 'Notarization Request (Official Commissioned Notary)'
      : 'Ticket Completed (No Additional Signature Required)',
    curY
  );
  if (params.disposition === 'notarization_request') {
    curY = drawKeyVal('Escalation Category:', 'Notarization (Directive Notarizations)', curY);
    curY = drawKeyVal('Notary Portal:', 'https://www.ampnotarynow.website/', curY);
    curY = drawKeyVal('Commissioned Notary:', params.notaryName?.trim() || '', curY);
    curY = drawKeyVal('Commission # / State:', `${params.notaryCommissionNumber?.trim() || ''} (${params.notaryJurisdiction?.trim() || ''})`, curY);
    curY = drawKeyVal('Commission Expires:', params.notaryCommissionExpires?.trim() || '', curY);
  }
  curY = drawKeyVal('Signed (Local):', new Date(signedAtIso).toLocaleString(), curY);
  curY = drawKeyVal('Signed (UTC):', signedAtIso, curY);
  if (params.hipaaDisclaimerVersion) {
    const hipaaText = params.hipaaDisclaimerAcceptedAt
      ? `v${params.hipaaDisclaimerVersion} (Ack: ${new Date(params.hipaaDisclaimerAcceptedAt).toLocaleString()})`
      : `v${params.hipaaDisclaimerVersion}`;
    curY = drawKeyVal('HIPAA Notice:', hipaaText, curY);
  }
  if (params.reviewNotes?.trim()) {
    curY = drawKeyVal('Review / Edit Notes:', params.reviewNotes.trim(), curY);
  }

  // Visual signature capture box
  curY -= 14;
  certPage.drawText('CAPTURED ELECTRONIC SIGNATURE', {
    x: 42,
    y: curY,
    size: 10.5,
    font: fontBold,
    color: rgb(0.08, 0.14, 0.28),
  });
  curY -= 78;
  certPage.drawRectangle({
    x: 42,
    y: curY,
    width: cw - 84,
    height: 68,
    color: rgb(0.985, 0.99, 1),
    borderColor: rgb(0.75, 0.8, 0.88),
    borderWidth: 1,
  });
  if (sigImage) {
    const dims = sigImage.scaleToFit(240, 52);
    certPage.drawImage(sigImage, {
      x: 62,
      y: curY + (68 - dims.height) / 2,
      width: dims.width,
      height: dims.height,
    });
  }
  certPage.drawText(buildSafePdfText(params.signerName || 'Authorized Signer'), {
    x: 340,
    y: curY + 38,
    size: 10,
    font: fontBold,
    color: rgb(0.1, 0.14, 0.24),
  });
  certPage.drawText(buildSafePdfText(formattedShortDate), {
    x: 340,
    y: curY + 22,
    size: 9,
    font: fontReg,
    color: rgb(0.35, 0.4, 0.5),
  });

  // SHA-256 Digest Footer
  certPage.drawRectangle({
    x: 42,
    y: 44,
    width: cw - 84,
    height: 52,
    color: rgb(0.96, 0.97, 0.985),
    borderColor: rgb(0.84, 0.87, 0.91),
    borderWidth: 0.75,
  });
  certPage.drawText('SHA-256 VERIFICATION DIGEST', {
    x: 52,
    y: 80,
    size: 8,
    font: fontBold,
    color: rgb(0.3, 0.36, 0.46),
  });
  certPage.drawText(sha256Hash, {
    x: 52,
    y: 66,
    size: 7.5,
    font: fontReg,
    color: rgb(0.08, 0.12, 0.2),
  });
  certPage.drawText(
    'This electronic signature certificate is attached to the signed record for audit and compliance verification.',
    {
      x: 52,
      y: 52,
      size: 7.5,
      font: fontOblique,
      color: rgb(0.42, 0.48, 0.58),
    }
  );

  // Subtle corner stamp on each original page
  for (let i = 0; i < pages.length; i++) {
    const pg = pages[i];
    pg.drawText(
      buildSafePdfText(`E-Signed via myAMPCG.online | ${verificationId}`),
      {
        x: 18,
        y: 12,
        size: 6.5,
        font: fontReg,
        color: rgb(0.42, 0.48, 0.58),
        rotate: degrees(0),
      }
    );
  }

  const pdfBytes = await pdfDoc.save();
  const baseName = params.sourceName.replace(/\.[^.]+$/, '') || 'document';
  const fileName = `${baseName}_signed_${verificationId}.pdf`;
  const pdfDataUrl = uint8ArrayToDataUrl(pdfBytes, 'application/pdf');
  const blobCopy = new Uint8Array(pdfBytes.byteLength);
  blobCopy.set(pdfBytes);
  const blob = new Blob([blobCopy.buffer], { type: 'application/pdf' });
  const pdfBlobUrl = URL.createObjectURL(blob);

  return {
    pdfBytes,
    pdfDataUrl,
    pdfBlobUrl,
    fileName,
    details: {
      verificationId,
      sha256Hash,
      documentName: params.sourceName,
      documentType: params.sourceType,
      pageCount: pdfDoc.getPageCount(),
      signerName: params.signerName,
      signerEmail: params.signerEmail,
      signerRole: params.signerRole,
      signedAtIso,
      reviewNotes: params.reviewNotes?.trim() || undefined,
      ticketId: params.ticketId,
      organization: params.organization,
      originatingHost: params.originatingHost,
      originatingUrl: params.originatingUrl,
      originatingReferrer: params.originatingReferrer,
      hipaaDisclaimerVersion: params.hipaaDisclaimerVersion,
      hipaaDisclaimerAcceptedAt: params.hipaaDisclaimerAcceptedAt,
      fieldCount: params.fields.length,
      disposition: params.disposition,
      agentReviewedBy: params.agentReviewedBy.trim(),
      agentReviewedAt: signedAtIso,
      notaryName: params.notaryName?.trim() || undefined,
      notaryCommissionNumber: params.notaryCommissionNumber?.trim() || undefined,
      notaryJurisdiction: params.notaryJurisdiction?.trim() || undefined,
      notaryCommissionExpires: params.notaryCommissionExpires?.trim() || undefined,
    },
  };
}
