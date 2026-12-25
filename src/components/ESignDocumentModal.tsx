import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  PenTool,
  Type,
  Calendar,
  User,
  FileSignature,
  Trash2,
  Download,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  Send,
  FolderArchive,
  RotateCcw,
  Move,
  FileText,
  ExternalLink,
  AlertCircle,
  Hash,
} from 'lucide-react';
import { Ticket } from '../types';
import {
  ESignField,
  ESignFieldType,
  GeneratedSignedPdfResult,
  generateSignedPdf,
  loadPdfPageCount,
  renderTypedSignatureToDataUrl,
} from '../utils/esignPdf';
import { captureOriginatingContext, AMP_NOTARY_NOW_URL, buildAmpNotaryNowUrl } from '../utils/correspondence';
import AmpNotaryNowPanel from './AmpNotaryNowPanel';

export interface ESignSourceDocument {
  name: string;
  url: string;
  type: string;
}

interface ESignDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDocument?: ESignSourceDocument | null;
  ticket?: Ticket | null;
  signerRole?: 'Client' | 'Agent';
  defaultSignerName?: string;
  defaultSignerEmail?: string;
  defaultAgentReviewedBy?: string;
  onAttachToSession?: (result: GeneratedSignedPdfResult) => void;
  onSaveToCabinet?: (result: GeneratedSignedPdfResult) => void;
  onCompleteTicketVerified?: (result: GeneratedSignedPdfResult) => void;
  onTransferToNotarizationRequest?: (details: { notes: string; agentName: string; documentName?: string }) => void;
}

const DEFAULT_FIELD_SIZE: Record<ESignFieldType, { width: number; height: number; label: string }> = {
  signature: { width: 0.30, height: 0.085, label: 'Signature' },
  initials: { width: 0.14, height: 0.06, label: 'Initials' },
  name: { width: 0.28, height: 0.05, label: 'Full Name' },
  date: { width: 0.20, height: 0.05, label: 'Date Signed' },
  text: { width: 0.28, height: 0.05, label: 'Text Note' },
};

export default function ESignDocumentModal({
  isOpen,
  onClose,
  initialDocument,
  ticket,
  signerRole = 'Agent',
  defaultSignerName = '',
  defaultSignerEmail = '',
  defaultAgentReviewedBy = '',
  onAttachToSession,
  onSaveToCabinet,
  onCompleteTicketVerified,
  onTransferToNotarizationRequest,
}: ESignDocumentModalProps) {
  const [sourceDoc, setSourceDoc] = useState<ESignSourceDocument | null>(initialDocument || null);
  const [pageCount, setPageCount] = useState(1);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [fields, setFields] = useState<ESignField[]>([]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [step, setStep] = useState<'place' | 'completed'>('place');

  // Signer info (no fake sample placeholders)
  const [signerName, setSignerName] = useState(defaultSignerName);
  const [signerEmail, setSignerEmail] = useState(defaultSignerEmail);
  const [reviewNotes, setReviewNotes] = useState('');

  // Signature pad
  const [sigMode, setSigMode] = useState<'draw' | 'type'>('draw');
  const [typedSig, setTypedSig] = useState(defaultSignerName);
  const [inkColor, setInkColor] = useState<'#0f172a' | '#1d4ed8'>('#0f172a');
  const [hasDrawnInk, setHasDrawnInk] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  // Generation & completion state
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedResult, setCompletedResult] = useState<GeneratedSignedPdfResult | null>(null);
  const [attachedNotice, setAttachedNotice] = useState(false);
  const [cabinetNotice, setCabinetNotice] = useState(false);
  const [pdfViewInteract, setPdfViewInteract] = useState(false);

  // Mandatory Agent Review & Disposition Gate
  const [agentReviewed, setAgentReviewed] = useState(false);
  const [agentReviewedBy, setAgentReviewedBy] = useState(defaultAgentReviewedBy || defaultSignerName || '');
  const [disposition, setDisposition] = useState<'completed_verified' | 'notarization_request'>('completed_verified');
  const [notaryMode, setNotaryMode] = useState<'transfer' | 'authenticate'>('transfer');
  const [notaryName, setNotaryName] = useState('');
  const [notaryCommissionNumber, setNotaryCommissionNumber] = useState('');
  const [notaryJurisdiction, setNotaryJurisdiction] = useState('');
  const [notaryCommissionExpires, setNotaryCommissionExpires] = useState('');
  const [notaryAuthenticated, setNotaryAuthenticated] = useState(false);
  const [transferredNotice, setTransferredNotice] = useState(false);
  const [showNotaryPortalModal, setShowNotaryPortalModal] = useState(false);

  // Dragging placed fields
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const fileUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSourceDoc(initialDocument || null);
    setStep('place');
    setErrorMsg('');
    setCompletedResult(prev => {
      if (prev?.pdfBlobUrl) URL.revokeObjectURL(prev.pdfBlobUrl);
      return null;
    });
    setAttachedNotice(false);
    setCabinetNotice(false);
    setTransferredNotice(false);
    setSignerName(defaultSignerName || '');
    setSignerEmail(defaultSignerEmail || '');
    setTypedSig(defaultSignerName || '');
    setReviewNotes('');
    setHasDrawnInk(false);
    setActivePageIndex(0);
    setPdfViewInteract(false);
    setAgentReviewed(false);
    setAgentReviewedBy(defaultAgentReviewedBy || defaultSignerName || '');
    setDisposition(ticket?.status === 'notarization_request' || ticket?.requiresCommissionedNotary ? 'notarization_request' : 'completed_verified');
    setNotaryMode(ticket?.status === 'notarization_request' || ticket?.requiresCommissionedNotary ? 'authenticate' : 'transfer');
    setNotaryName(ticket?.notaryName || '');
    setNotaryCommissionNumber(ticket?.notaryCommissionNumber || '');
    setNotaryJurisdiction(ticket?.notaryJurisdiction || '');
    setNotaryCommissionExpires(ticket?.notaryCommissionExpires || '');
    setNotaryAuthenticated(false);
    setFields([
      {
        id: `fld-${Date.now()}-sig`,
        type: 'signature',
        label: 'Signature',
        x: 0.1,
        y: 0.72,
        width: 0.30,
        height: 0.085,
        pageIndex: 0,
      },
      {
        id: `fld-${Date.now()}-date`,
        type: 'date',
        label: 'Date Signed',
        x: 0.44,
        y: 0.755,
        width: 0.20,
        height: 0.05,
        value: new Date().toLocaleDateString(),
        pageIndex: 0,
      },
    ]);
    setSelectedFieldId(null);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && canvasRef.current) {
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  }, [isOpen, initialDocument, defaultSignerName, defaultSignerEmail]);

  useEffect(() => {
    if (!isOpen || !sourceDoc) {
      setPageCount(1);
      return;
    }
    const isPdf = sourceDoc.type.includes('pdf') || sourceDoc.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      loadPdfPageCount(sourceDoc.url).then(count => setPageCount(count));
    } else {
      setPageCount(1);
    }
  }, [isOpen, sourceDoc]);

  useEffect(() => {
    return () => {
      if (completedResult?.pdfBlobUrl) {
        URL.revokeObjectURL(completedResult.pdfBlobUrl);
      }
    };
  }, [completedResult]);

  if (!isOpen) return null;

  const isPdfDoc = Boolean(
    sourceDoc && (sourceDoc.type.includes('pdf') || sourceDoc.name.toLowerCase().endsWith('.pdf'))
  );
  const isImageDoc = Boolean(
    sourceDoc && (sourceDoc.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(sourceDoc.name))
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = file.type.startsWith('image/') || file.type === 'application/pdf' || /\.(png|jpe?g|webp|gif|pdf)$/i.test(file.name);
    if (!ok) {
      setErrorMsg('Please upload an image (PNG, JPG, WebP) or PDF document.');
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      setSourceDoc({
        name: file.name,
        url: reader.result as string,
        type: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'),
      });
      setActivePageIndex(0);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addField = (type: ESignFieldType) => {
    const spec = DEFAULT_FIELD_SIZE[type];
    const id = `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const countOnPage = fields.filter(f => f.pageIndex === activePageIndex).length;
    const offset = (countOnPage % 5) * 0.04;
    const newField: ESignField = {
      id,
      type,
      label: spec.label,
      x: Math.min(0.95 - spec.width, 0.12 + offset),
      y: Math.min(0.92 - spec.height, 0.58 + offset),
      width: spec.width,
      height: spec.height,
      value:
        type === 'date'
          ? new Date().toLocaleDateString()
          : type === 'name'
            ? signerName
            : type === 'initials'
              ? signerName.split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0, 3).toUpperCase()
              : '',
      pageIndex: activePageIndex,
    };
    setFields(prev => [...prev, newField]);
    setSelectedFieldId(id);
  };

  const updateField = (id: string, patch: Partial<ESignField>) => {
    setFields(prev => prev.map(f => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeField = (id: string) => {
    setFields(prev => prev.filter(f => f.id !== id));
    if (selectedFieldId === id) setSelectedFieldId(null);
  };

  // Drag handlers on placement surface
  const handleFieldPointerDown = (e: React.PointerEvent, field: ESignField) => {
    e.stopPropagation();
    const container = pageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const pointerX = (e.clientX - rect.left) / rect.width;
    const pointerY = (e.clientY - rect.top) / rect.height;
    dragStateRef.current = {
      id: field.id,
      offsetX: pointerX - field.x,
      offsetY: pointerY - field.y,
    };
    setSelectedFieldId(field.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleFieldPointerMove = (e: React.PointerEvent, field: ESignField) => {
    if (!dragStateRef.current || dragStateRef.current.id !== field.id) return;
    const container = pageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const rawX = (e.clientX - rect.left) / rect.width - dragStateRef.current.offsetX;
    const rawY = (e.clientY - rect.top) / rect.height - dragStateRef.current.offsetY;
    const clampedX = Math.max(0, Math.min(1 - field.width, rawX));
    const clampedY = Math.max(0, Math.min(1 - field.height, rawY));
    updateField(field.id, { x: clampedX, y: clampedY });
  };

  const handleFieldPointerUp = (e: React.PointerEvent) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  // Signature Canvas Drawing Handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleSigDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
    setHasDrawnInk(true);
    canvas.setPointerCapture(e.pointerId);
  };

  const handleSigMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleSigUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const clearSignatureCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnInk(false);
  };

  const getActiveSignatureDataUrl = (): string => {
    if (sigMode === 'type') {
      if (!typedSig.trim()) return '';
      return renderTypedSignatureToDataUrl(typedSig, inkColor);
    }
    if (!hasDrawnInk || !canvasRef.current) return '';
    return canvasRef.current.toDataURL('image/png');
  };

  const handleTransferToNotarization = () => {
    setErrorMsg('');
    if (!agentReviewed) {
      setErrorMsg('Please confirm agent review before transferring as a Notarization Request.');
      return;
    }
    if (!agentReviewedBy.trim()) {
      setErrorMsg('Please enter the reviewing agent name.');
      return;
    }
    if (onTransferToNotarizationRequest) {
      onTransferToNotarizationRequest({
        notes: reviewNotes.trim(),
        agentName: agentReviewedBy.trim(),
        documentName: sourceDoc?.name,
      });
    }
    setTransferredNotice(true);
  };

  const handleGenerateSignedPdf = async () => {
    setErrorMsg('');
    if (signerRole !== 'Agent') {
      setErrorMsg('Document generation requires authorized agent review.');
      return;
    }
    if (!sourceDoc) {
      setErrorMsg('Please upload a document or image first.');
      return;
    }
    if (!agentReviewed) {
      setErrorMsg('Please confirm that you have reviewed this document before generating or finalizing.');
      return;
    }
    if (!agentReviewedBy.trim()) {
      setErrorMsg('Please enter the reviewing agent name.');
      return;
    }
    if (disposition === 'notarization_request') {
      if (notaryMode !== 'authenticate') {
        handleTransferToNotarization();
        return;
      }
      if (
        !notaryAuthenticated ||
        !notaryName.trim() ||
        !notaryCommissionNumber.trim() ||
        !notaryJurisdiction.trim() ||
        !notaryCommissionExpires.trim()
      ) {
        setErrorMsg('Official Commissioned Notary name, commission #, jurisdiction, expiration date, and authentication confirmation are required.');
        return;
      }
    }
    if (!signerName.trim()) {
      setErrorMsg('Please enter the signer full name.');
      return;
    }
    const sigUrl = getActiveSignatureDataUrl();
    if (!sigUrl) {
      setErrorMsg(sigMode === 'draw' ? 'Please draw your signature in the pad.' : 'Please type your signature.');
      return;
    }
    if (fields.length === 0) {
      setErrorMsg('Please place at least one signature or review field on the document.');
      return;
    }

    setIsGenerating(true);
    try {
      const originCtx = captureOriginatingContext();
      const result = await generateSignedPdf({
        sourceName: sourceDoc.name,
        sourceUrl: sourceDoc.url,
        sourceType: sourceDoc.type,
        fields,
        signatureDataUrl: sigUrl,
        signerName: signerName.trim(),
        signerEmail: signerEmail.trim(),
        signerRole,
        reviewNotes,
        ticketId: ticket?.id,
        organization: ticket?.organization,
        originatingHost: ticket?.originatingHost || originCtx.originatingHost || undefined,
        originatingUrl: ticket?.originatingUrl || originCtx.originatingUrl || undefined,
        originatingReferrer: ticket?.originatingReferrer || originCtx.originatingReferrer,
        hipaaDisclaimerVersion: ticket?.hipaaDisclaimerVersion,
        hipaaDisclaimerAcceptedAt: ticket?.hipaaDisclaimerAcceptedAt,
        disposition,
        agentReviewed,
        agentReviewedBy: agentReviewedBy.trim(),
        notaryName: disposition === 'notarization_request' ? notaryName.trim() : undefined,
        notaryCommissionNumber: disposition === 'notarization_request' ? notaryCommissionNumber.trim() : undefined,
        notaryJurisdiction: disposition === 'notarization_request' ? notaryJurisdiction.trim() : undefined,
        notaryCommissionExpires: disposition === 'notarization_request' ? notaryCommissionExpires.trim() : undefined,
        notaryAuthenticated: disposition === 'notarization_request' ? notaryAuthenticated : undefined,
      });
      setCompletedResult(result);
      setStep('completed');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate completed PDF.');
    } finally {
      setIsGenerating(false);
    }
  };

  const visibleFields = fields.filter(f => f.pageIndex === activePageIndex);
  const selectedField = fields.find(f => f.id === selectedFieldId) || null;
  const previewSigUrl = sigMode === 'type' ? (typedSig.trim() ? renderTypedSignatureToDataUrl(typedSig, inkColor) : '') : (hasDrawnInk && canvasRef.current ? canvasRef.current.toDataURL('image/png') : '');

  if (signerRole !== 'Agent') {
    return (
      <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
          <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <ShieldCheck className="w-4 h-4 text-amber-300" />
              <span>Agent Review Required</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              aria-label="Close notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
            <p className="font-semibold text-slate-900">
              System-generated and signed documents cannot be created or finalized without authorized agent review.
            </p>
            <p>
              Uploaded files remain queued until an authorized agent reviews them and either completes the ticket on a Verification ID or transfers it as a Notarization Request requiring an Official Commissioned Notary.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/25 border border-blue-400/40 flex items-center justify-center shrink-0">
              <FileSignature className="w-4 h-4 text-blue-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                {step === 'completed'
                  ? 'Completed Signed PDF & Session Details'
                  : 'Document Review, Signature Placement & E-Sign'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {sourceDoc ? sourceDoc.name : 'Upload an image or PDF to review and sign'}
                {ticket?.id ? ` · Session #${ticket.id}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {step === 'completed' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Signed &amp; Sealed
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              aria-label="Close e-sign studio"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Hidden uploader */}
        <input
          ref={fileUploadRef}
          type="file"
          accept="image/*,application/pdf"
          onChange={handleFileUpload}
          className="hidden"
        />

        {/* Body */}
        {step === 'place' ? (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_340px] overflow-hidden">
            {/* Left: Interactive Document Surface */}
            <div className="flex flex-col min-h-0 bg-slate-100 border-b lg:border-b-0 lg:border-r border-slate-200">
              {/* Field Placement Toolbar */}
              <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileUploadRef.current?.click()}
                    className="px-2.5 py-1.5 text-[11px] font-bold bg-slate-900 text-white rounded-lg hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {sourceDoc ? 'Replace File' : 'Upload File'}
                  </button>
                  <span className="h-5 w-px bg-slate-200 mx-1" />
                  <button
                    type="button"
                    disabled={!sourceDoc}
                    onClick={() => addField('signature')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5" /> Signature
                  </button>
                  <button
                    type="button"
                    disabled={!sourceDoc}
                    onClick={() => addField('initials')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    Initials
                  </button>
                  <button
                    type="button"
                    disabled={!sourceDoc}
                    onClick={() => addField('name')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" /> Name
                  </button>
                  <button
                    type="button"
                    disabled={!sourceDoc}
                    onClick={() => addField('date')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" /> Date
                  </button>
                  <button
                    type="button"
                    disabled={!sourceDoc}
                    onClick={() => addField('text')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                  >
                    <Type className="w-3.5 h-3.5" /> Text
                  </button>
                </div>

                {isPdfDoc && (
                  <div className="flex items-center gap-2 text-[11px]">
                    {pageCount > 1 && (
                      <div className="flex items-center gap-1">
                        <span className="text-slate-500 font-semibold">Page:</span>
                        <select
                          value={activePageIndex}
                          onChange={e => setActivePageIndex(Number(e.target.value))}
                          className="border border-slate-300 rounded-md px-1.5 py-1 bg-white font-bold text-slate-800"
                        >
                          {Array.from({ length: pageCount }).map((_, idx) => (
                            <option key={idx} value={idx}>
                              {idx + 1} of {pageCount}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setPdfViewInteract(v => !v)}
                      className={`px-2 py-1 rounded-md border font-semibold cursor-pointer ${
                        pdfViewInteract
                          ? 'bg-amber-50 border-amber-300 text-amber-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {pdfViewInteract ? 'Back to Field Placement' : 'Scroll PDF Preview'}
                    </button>
                  </div>
                )}
              </div>

              {/* Document Canvas */}
              <div className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 flex items-start justify-center">
                {!sourceDoc ? (
                  <button
                    type="button"
                    onClick={() => fileUploadRef.current?.click()}
                    className="my-auto w-full max-w-md border-2 border-dashed border-slate-300 hover:border-blue-500 bg-white rounded-2xl p-10 text-center transition-colors cursor-pointer space-y-3"
                  >
                    <Upload className="w-10 h-10 text-blue-600 mx-auto" />
                    <div className="text-sm font-bold text-slate-900">
                      Upload an Image or PDF for Review &amp; E-Signature
                    </div>
                    <p className="text-xs text-slate-500">
                      Drag &amp; place signature, initials, date, name, and note fields directly on the document to generate a sealed PDF.
                    </p>
                  </button>
                ) : (
                  <div
                    ref={pageContainerRef}
                    onClick={() => setSelectedFieldId(null)}
                    className="relative bg-white shadow-xl border border-slate-300 w-full max-w-[640px] aspect-[8.5/11] overflow-hidden select-none rounded-sm"
                  >
                    {isImageDoc ? (
                      <img
                        src={sourceDoc.url}
                        alt={sourceDoc.name}
                        draggable={false}
                        className="w-full h-full object-contain pointer-events-none bg-white"
                      />
                    ) : isPdfDoc ? (
                      <iframe
                        src={`${sourceDoc.url}#page=${activePageIndex + 1}&toolbar=0&navpanes=0`}
                        title={sourceDoc.name}
                        className={`w-full h-full border-0 ${pdfViewInteract ? 'pointer-events-auto' : 'pointer-events-none'}`}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-slate-500">
                        <FileText className="w-12 h-12 text-slate-400 mb-2" />
                        <p className="text-sm font-bold text-slate-800">{sourceDoc.name}</p>
                        <p className="text-xs mt-1">Place fields below to generate a signed review sheet PDF.</p>
                      </div>
                    )}

                    {/* Draggable Placed Fields Overlay */}
                    {!pdfViewInteract &&
                      visibleFields.map(field => {
                        const isSelected = field.id === selectedFieldId;
                        const displayVal =
                          field.type === 'date'
                            ? field.value || new Date().toLocaleDateString()
                            : field.type === 'name'
                              ? field.value || signerName || 'Full Name'
                              : field.type === 'initials'
                                ? field.value ||
                                  (signerName
                                    ? signerName.split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0, 3).toUpperCase()
                                    : 'INIT')
                                : field.value || field.label;

                        return (
                          <div
                            key={field.id}
                            onPointerDown={e => handleFieldPointerDown(e, field)}
                            onPointerMove={e => handleFieldPointerMove(e, field)}
                            onPointerUp={handleFieldPointerUp}
                            onClick={e => {
                              e.stopPropagation();
                              setSelectedFieldId(field.id);
                            }}
                            style={{
                              left: `${field.x * 100}%`,
                              top: `${field.y * 100}%`,
                              width: `${field.width * 100}%`,
                              height: `${field.height * 100}%`,
                            }}
                            className={`absolute rounded border-2 flex items-center justify-center px-1.5 cursor-move touch-none transition-shadow ${
                              isSelected
                                ? 'border-blue-600 bg-blue-50/90 shadow-lg ring-2 ring-blue-500/30 z-20'
                                : 'border-blue-500/70 bg-blue-50/75 hover:bg-blue-50/90 z-10'
                            }`}
                          >
                            {field.type === 'signature' && previewSigUrl ? (
                              <img
                                src={previewSigUrl}
                                alt="Signature preview"
                                draggable={false}
                                className="max-w-full max-h-full object-contain pointer-events-none"
                              />
                            ) : (
                              <span
                                className={`text-[11px] truncate pointer-events-none ${
                                  field.type === 'initials'
                                    ? 'italic font-bold text-slate-900'
                                    : field.type === 'name'
                                      ? 'font-bold text-slate-900'
                                      : 'font-medium text-blue-900'
                                }`}
                              >
                                {displayVal}
                              </span>
                            )}

                            <span className="absolute -top-4 left-0 bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-t flex items-center gap-0.5 whitespace-nowrap">
                              <Move className="w-2.5 h-2.5" />
                              {field.label}
                            </span>

                            {isSelected && (
                              <button
                                type="button"
                                onPointerDown={e => e.stopPropagation()}
                                onClick={e => {
                                  e.stopPropagation();
                                  removeField(field.id);
                                }}
                                className="absolute -top-3 -right-3 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow hover:bg-rose-700 cursor-pointer"
                                title="Remove field"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Signer Details, Field Inspector & Signature Pad */}
            <div className="bg-white flex flex-col min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-lg text-[11px] font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Selected Field Controls */}
              {selectedField && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-950 text-[11px] uppercase tracking-wide">
                      Selected: {selectedField.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeField(selectedField.id)}
                      className="text-rose-600 hover:text-rose-800 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                  {(selectedField.type === 'text' || selectedField.type === 'name' || selectedField.type === 'initials' || selectedField.type === 'date') && (
                    <input
                      type="text"
                      value={selectedField.value || ''}
                      onChange={e => updateField(selectedField.id, { value: e.target.value })}
                      placeholder={`Enter ${selectedField.label.toLowerCase()}`}
                      className="w-full bg-white border border-blue-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] font-semibold text-slate-600">
                      Width ({Math.round(selectedField.width * 100)}%)
                      <input
                        type="range"
                        min={0.12}
                        max={0.65}
                        step={0.01}
                        value={selectedField.width}
                        onChange={e => updateField(selectedField.id, { width: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </label>
                    <label className="text-[10px] font-semibold text-slate-600">
                      Height ({Math.round(selectedField.height * 100)}%)
                      <input
                        type="range"
                        min={0.04}
                        max={0.18}
                        step={0.005}
                        value={selectedField.height}
                        onChange={e => updateField(selectedField.id, { height: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Signer Info */}
              <div className="space-y-2.5">
                <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Signer Information ({signerRole})
                </h3>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={signerName}
                    onChange={e => {
                      setSignerName(e.target.value);
                      if (!typedSig) setTypedSig(e.target.value);
                    }}
                    placeholder="Signer full name"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    autoComplete="off"
                    value={signerEmail}
                    onChange={e => setSignerEmail(e.target.value)}
                    placeholder="Signer email address"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Review / Edit Notes <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={e => setReviewNotes(e.target.value)}
                    placeholder="Document review notes recorded on certificate"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                </div>
              </div>

              {/* Signature Pad */}
              <div className="space-y-2 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Electronic Signature
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInkColor('#0f172a')}
                      className={`w-4 h-4 rounded-full bg-slate-900 border-2 cursor-pointer ${inkColor === '#0f172a' ? 'border-blue-500 scale-110' : 'border-transparent'}`}
                      title="Black Ink"
                    />
                    <button
                      type="button"
                      onClick={() => setInkColor('#1d4ed8')}
                      className={`w-4 h-4 rounded-full bg-blue-700 border-2 cursor-pointer ${inkColor === '#1d4ed8' ? 'border-slate-900 scale-110' : 'border-transparent'}`}
                      title="Blue Ink"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setSigMode('draw')}
                    className={`py-1.5 text-[11px] font-bold rounded-md cursor-pointer ${
                      sigMode === 'draw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Draw
                  </button>
                  <button
                    type="button"
                    onClick={() => setSigMode('type')}
                    className={`py-1.5 text-[11px] font-bold rounded-md cursor-pointer ${
                      sigMode === 'type' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Type
                  </button>
                </div>

                {sigMode === 'draw' ? (
                  <div className="relative">
                    <canvas
                      ref={canvasRef}
                      width={520}
                      height={150}
                      onPointerDown={handleSigDown}
                      onPointerMove={handleSigMove}
                      onPointerUp={handleSigUp}
                      onPointerLeave={handleSigUp}
                      className="w-full h-28 bg-slate-50 border border-slate-300 rounded-xl cursor-crosshair touch-none"
                    />
                    <button
                      type="button"
                      onClick={clearSignatureCanvas}
                      className="absolute top-1.5 right-1.5 px-2 py-0.5 bg-white/90 border border-slate-300 rounded text-[10px] font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Clear
                    </button>
                    {!hasDrawnInk && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400 font-medium">
                        Draw signature here
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      autoComplete="off"
                      value={typedSig}
                      onChange={e => setTypedSig(e.target.value)}
                      placeholder="Type signature text"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="h-20 bg-slate-50 border border-slate-300 rounded-xl flex items-center justify-center px-3 overflow-hidden">
                      <span
                        className="text-2xl italic truncate"
                        style={{ color: inkColor, fontFamily: 'Georgia, serif' }}
                      >
                        {typedSig || 'Signature preview'}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Mandatory Agent Review & Disposition Gate */}
              <div className="space-y-2.5 border-t border-slate-200 pt-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  Required Agent Review &amp; Disposition
                </h3>
                <label className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agentReviewed}
                    onChange={e => setAgentReviewed(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-slate-900 focus:ring-amber-500"
                  />
                  <span className="text-[11px] font-semibold text-amber-950 leading-snug">
                    I confirm I have reviewed this document before completing or transferring.
                  </span>
                </label>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Reviewing Agent Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={agentReviewedBy}
                    onChange={e => setAgentReviewedBy(e.target.value)}
                    placeholder="Authorized agent full name"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={`flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer text-[11px] ${disposition === 'completed_verified' ? 'bg-emerald-50 border-emerald-400 text-emerald-950' : 'bg-white border-slate-200 text-slate-700'}`}>
                    <input
                      type="radio"
                      name="docDisposition"
                      checked={disposition === 'completed_verified'}
                      onChange={() => setDisposition('completed_verified')}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-bold">Complete &amp; Summarize on Verification ID</div>
                      <div className="text-[10px] opacity-80">No additional signature required. Ticket marked completed after review.</div>
                    </div>
                  </label>
                  <label className={`flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer text-[11px] ${disposition === 'notarization_request' ? 'bg-purple-50 border-purple-400 text-purple-950' : 'bg-white border-slate-200 text-slate-700'}`}>
                    <input
                      type="radio"
                      name="docDisposition"
                      checked={disposition === 'notarization_request'}
                      onChange={() => setDisposition('notarization_request')}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-bold">Notarization Request (Commissioned Notary)</div>
                      <div className="text-[10px] opacity-80">Requires document review, authentication &amp; Official Commissioned Notary signature.</div>
                    </div>
                  </label>
                </div>

                {disposition === 'notarization_request' && (
                  <div className="bg-purple-50/70 border border-purple-200 rounded-xl p-2.5 space-y-2 text-[11px]">
                    <div className="grid grid-cols-2 gap-1 bg-white p-0.5 rounded-lg border border-purple-200">
                      <button
                        type="button"
                        onClick={() => setNotaryMode('transfer')}
                        className={`py-1 rounded-md font-bold cursor-pointer ${notaryMode === 'transfer' ? 'bg-purple-700 text-white' : 'text-purple-800'}`}
                      >
                        Transfer Ticket
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotaryMode('authenticate')}
                        className={`py-1 rounded-md font-bold cursor-pointer ${notaryMode === 'authenticate' ? 'bg-purple-700 text-white' : 'text-purple-800'}`}
                      >
                        Notary Sign Now
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 bg-white border border-purple-200 rounded-lg p-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-bold text-purple-950 uppercase tracking-wide">Escalation: Notarization</div>
                        <div className="text-[10px] text-purple-700 truncate">{AMP_NOTARY_NOW_URL}</div>
                      </div>
                      <a
                        href={buildAmpNotaryNowUrl(ticket || undefined)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded-md bg-purple-700 hover:bg-purple-800 text-white text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open Portal
                      </a>
                      <button
                        type="button"
                        onClick={() => setShowNotaryPortalModal(true)}
                        className="px-2 py-1 rounded-md bg-purple-100 hover:bg-purple-200 text-purple-900 text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        Handoff Panel
                      </button>
                    </div>
                    {notaryMode === 'authenticate' && (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={notaryName}
                          onChange={e => setNotaryName(e.target.value)}
                          placeholder="Official Commissioned Notary full name *"
                          className="w-full bg-white border border-purple-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                        <input
                          type="text"
                          value={notaryCommissionNumber}
                          onChange={e => setNotaryCommissionNumber(e.target.value)}
                          placeholder="Commission number *"
                          className="w-full bg-white border border-purple-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={notaryJurisdiction}
                            onChange={e => setNotaryJurisdiction(e.target.value)}
                            placeholder="State / Jurisdiction *"
                            className="w-full bg-white border border-purple-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                          />
                          <input
                            type="date"
                            value={notaryCommissionExpires}
                            onChange={e => setNotaryCommissionExpires(e.target.value)}
                            className="w-full bg-white border border-purple-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                            title="Commission expiration date"
                          />
                        </div>
                        <label className="flex items-start gap-1.5 pt-0.5 cursor-pointer text-[10px] font-semibold text-purple-950">
                          <input
                            type="checkbox"
                            checked={notaryAuthenticated}
                            onChange={e => setNotaryAuthenticated(e.target.checked)}
                            className="mt-0.5"
                          />
                          <span>Official Commissioned Notary confirms identity authentication, review, and seal authorization.</span>
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {transferredNotice ? (
                <div className="p-2.5 rounded-xl bg-purple-100 border border-purple-300 text-purple-950 text-[11px] font-bold flex items-center gap-2 mt-auto">
                  <CheckCircle2 className="w-4 h-4 text-purple-700 shrink-0" />
                  <span>Transferred as Notarization Request. Pending Official Commissioned Notary signature.</span>
                </div>
              ) : disposition === 'notarization_request' && notaryMode === 'transfer' ? (
                <button
                  type="button"
                  disabled={!agentReviewed || !agentReviewedBy.trim()}
                  onClick={handleTransferToNotarization}
                  className="w-full py-2.5 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm cursor-pointer mt-auto"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Transfer Ticket to Notarization Request</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isGenerating || !sourceDoc || !agentReviewed || !agentReviewedBy.trim() || (disposition === 'notarization_request' && !notaryAuthenticated)}
                  onClick={handleGenerateSignedPdf}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm cursor-pointer mt-auto"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating Verified PDF...</span>
                    </>
                  ) : (
                    <>
                      <FileSignature className="w-4 h-4" />
                      <span>
                        {disposition === 'notarization_request'
                          ? 'Seal Notarized PDF (Commissioned Notary)'
                          : 'Complete & Generate Verified PDF'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        ) : (
          /* COMPLETED SIGNED PDF VIEWER & SESSION SIGNATURE DETAILS */
          completedResult && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_340px] overflow-hidden">
              <div className="bg-slate-200 flex flex-col min-h-0">
                <div className="px-4 py-2 bg-slate-800 text-slate-200 text-[11px] flex items-center justify-between gap-2 shrink-0">
                  <span className="font-mono truncate">{completedResult.fileName}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={completedResult.pdfBlobUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-700 hover:bg-slate-600 rounded text-white font-semibold"
                    >
                      <ExternalLink className="w-3 h-3" /> Open PDF
                    </a>
                    <a
                      href={completedResult.pdfBlobUrl}
                      download={completedResult.fileName}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-500 rounded text-white font-semibold"
                    >
                      <Download className="w-3 h-3" /> Download
                    </a>
                  </div>
                </div>
                <iframe
                  src={`${completedResult.pdfBlobUrl}#toolbar=1&navpanes=0`}
                  title={completedResult.fileName}
                  className="w-full flex-1 min-h-[380px] border-0 bg-white"
                />
              </div>

              <div className="bg-white border-l border-slate-200 overflow-y-auto p-4 space-y-4 text-xs">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Completed Signed PDF Ready</span>
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    All placed signature fields and the Session Signature Certificate page have been sealed into this PDF.
                  </p>
                </div>

                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Session Signature Details
                  </h3>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-[11px]">
                    <div>
                      <span className="text-slate-500 block font-semibold">Verification ID</span>
                      <span className="font-mono font-bold text-slate-900 break-all">
                        {completedResult.details.verificationId}
                      </span>
                    </div>
                    <div className="border-t border-slate-200 pt-1.5 grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-slate-500 block font-semibold">Signer</span>
                        <span className="font-bold text-slate-900">{completedResult.details.signerName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-semibold">Role</span>
                        <span className="font-bold text-slate-900">{completedResult.details.signerRole}</span>
                      </div>
                    </div>
                    {completedResult.details.signerEmail && (
                      <div className="border-t border-slate-200 pt-1.5">
                        <span className="text-slate-500 block font-semibold">Signer Email</span>
                        <span className="font-mono text-slate-800 break-all">{completedResult.details.signerEmail}</span>
                      </div>
                    )}
                    <div className="border-t border-slate-200 pt-1.5 grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-slate-500 block font-semibold">Session / Ticket</span>
                        <span className="font-mono font-bold text-slate-900">
                          {completedResult.details.ticketId ? `#${completedResult.details.ticketId}` : 'Direct'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-semibold">Pages</span>
                        <span className="font-bold text-slate-900">{completedResult.details.pageCount} (incl. cert)</span>
                      </div>
                    </div>
                    {completedResult.details.organization && (
                      <div className="border-t border-slate-200 pt-1.5">
                        <span className="text-slate-500 block font-semibold">Organization</span>
                        <span className="font-semibold text-slate-900">{completedResult.details.organization}</span>
                      </div>
                    )}
                    <div className="border-t border-slate-200 pt-1.5">
                      <span className="text-slate-500 block font-semibold">Timestamp (Local)</span>
                      <span className="font-mono text-slate-800">
                        {new Date(completedResult.details.signedAtIso).toLocaleString()}
                      </span>
                    </div>
                    {completedResult.details.originatingHost && (
                      <div className="border-t border-slate-200 pt-1.5">
                        <span className="text-slate-500 block font-semibold">Originating Host</span>
                        <span className="font-mono text-slate-800 break-all">
                          {completedResult.details.originatingHost}
                        </span>
                      </div>
                    )}
                    {completedResult.details.originatingUrl && (
                      <div className="border-t border-slate-200 pt-1.5">
                        <span className="text-slate-500 block font-semibold">Originating URL</span>
                        <span className="font-mono text-[10px] text-slate-700 break-all">
                          {completedResult.details.originatingUrl}
                        </span>
                      </div>
                    )}
                    <div className="border-t border-slate-200 pt-1.5">
                      <span className="text-slate-500 font-semibold flex items-center gap-1">
                        <Hash className="w-3 h-3" /> SHA-256 Digest
                      </span>
                      <span className="font-mono text-[9.5px] text-slate-700 break-all block mt-0.5">
                        {completedResult.details.sha256Hash}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-1">
                  <a
                    href={completedResult.pdfBlobUrl}
                    download={completedResult.fileName}
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download Signed PDF
                  </a>

                  {onCompleteTicketVerified && completedResult.details.disposition === 'completed_verified' && (
                    <button
                      type="button"
                      disabled={attachedNotice}
                      onClick={() => {
                        onCompleteTicketVerified(completedResult);
                        setAttachedNotice(true);
                      }}
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{attachedNotice ? 'Ticket Completed with Verification ID' : 'Complete Ticket on Verification ID'}</span>
                    </button>
                  )}

                  {onAttachToSession && (
                    <button
                      type="button"
                      disabled={attachedNotice}
                      onClick={() => {
                        onAttachToSession(completedResult);
                        setAttachedNotice(true);
                      }}
                      className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {attachedNotice ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" /> Attached to Session
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" /> Attach to Active Session
                        </>
                      )}
                    </button>
                  )}

                  {onSaveToCabinet && (
                    <button
                      type="button"
                      disabled={cabinetNotice}
                      onClick={() => {
                        onSaveToCabinet(completedResult);
                        setCabinetNotice(true);
                      }}
                      className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {cabinetNotice ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" /> Saved to File Cabinet
                        </>
                      ) : (
                        <>
                          <FolderArchive className="w-4 h-4" /> Save to File Cabinet
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setStep('place')}
                    className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Edit / Adjust Signature Placement
                  </button>
                </div>
              </div>
            </div>
          )
        )}
      </div>
      {showNotaryPortalModal && (
        <AmpNotaryNowPanel
          mode="modal"
          ticket={ticket}
          onClose={() => setShowNotaryPortalModal(false)}
        />
      )}
    </div>
  );
}
