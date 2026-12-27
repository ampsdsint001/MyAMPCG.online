import React, { useEffect, useRef, useState } from 'react';
import { Minus, Maximize2, X, GripHorizontal } from 'lucide-react';

interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FloatingResizableWindowProps {
  windowKey: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  accent?: 'navy' | 'emerald';
  isOpen: boolean;
  onClose: () => void;
  defaultRect: WindowRect;
  minWidth?: number;
  minHeight?: number;
  zIndex?: number;
  onFocus?: () => void;
  children: React.ReactNode;
}

function clampRect(rect: WindowRect, minWidth: number, minHeight: number): WindowRect {
  if (typeof window === 'undefined') return rect;
  const maxW = Math.max(minWidth, window.innerWidth - 24);
  const maxH = Math.max(minHeight, window.innerHeight - 24);
  const width = Math.min(Math.max(rect.width, minWidth), maxW);
  const height = Math.min(Math.max(rect.height, minHeight), maxH);
  const x = Math.min(Math.max(rect.x, 8), Math.max(8, window.innerWidth - width - 8));
  const y = Math.min(Math.max(rect.y, 8), Math.max(8, window.innerHeight - 48));
  return { x, y, width, height };
}

export function FloatingResizableWindow({
  windowKey,
  title,
  subtitle,
  icon,
  accent = 'navy',
  isOpen,
  onClose,
  defaultRect,
  minWidth = 300,
  minHeight = 220,
  zIndex = 60,
  onFocus,
  children,
}: FloatingResizableWindowProps) {
  const storageKey = `amp_floating_win_${windowKey}`;

  const [rect, setRect] = useState<WindowRect>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          typeof parsed?.x === 'number' &&
          typeof parsed?.y === 'number' &&
          typeof parsed?.width === 'number' &&
          typeof parsed?.height === 'number'
        ) {
          return clampRect(parsed, minWidth, minHeight);
        }
      }
    } catch {
      // ignore storage errors
    }
    return clampRect(defaultRect, minWidth, minHeight);
  });

  const [minimized, setMinimized] = useState(false);
  const dragStateRef = useRef<{
    mode: 'drag' | 'resize';
    startX: number;
    startY: number;
    origRect: WindowRect;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rect));
    } catch {
      // ignore
    }
  }, [rect, storageKey]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state) return;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (state.mode === 'drag') {
        setRect(
          clampRect(
            {
              ...state.origRect,
              x: state.origRect.x + dx,
              y: state.origRect.y + dy,
            },
            minWidth,
            minHeight
          )
        );
      } else {
        setRect(
          clampRect(
            {
              ...state.origRect,
              width: state.origRect.width + dx,
              height: state.origRect.height + dy,
            },
            minWidth,
            minHeight
          )
        );
      }
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [minWidth, minHeight]);

  useEffect(() => {
    const handleResize = () => {
      setRect((prev) => clampRect(prev, minWidth, minHeight));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [minWidth, minHeight]);

  if (!isOpen) return null;

  const headerClass =
    accent === 'emerald'
      ? 'bg-emerald-900 text-white border-emerald-800'
      : 'bg-slate-900 text-white border-slate-800';

  const startInteraction = (e: React.PointerEvent, mode: 'drag' | 'resize') => {
    e.preventDefault();
    e.stopPropagation();
    onFocus?.();
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origRect: rect,
    };
  };

  return (
    <div
      onMouseDown={() => onFocus?.()}
      style={{
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: minimized ? 'auto' : `${rect.height}px`,
        zIndex,
      }}
      className="fixed flex flex-col rounded-2xl shadow-2xl border border-slate-300/90 bg-white overflow-hidden select-auto"
      role="dialog"
      aria-label={title}
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={(e) => startInteraction(e, 'drag')}
        className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 cursor-move select-none shrink-0 ${headerClass}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 opacity-50 shrink-0" />
          {icon && <span className="shrink-0">{icon}</span>}
          <div className="min-w-0 leading-tight">
            <div className="text-xs font-extrabold truncate">{title}</div>
            {subtitle && (
              <div className="text-[10px] opacity-75 truncate">{subtitle}</div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            className="p-1 rounded hover:bg-white/15 text-white/80 hover:text-white cursor-pointer"
            title={minimized ? 'Restore window' : 'Minimize window'}
            aria-label={minimized ? 'Restore window' : 'Minimize window'}
          >
            {minimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-rose-600 text-white/80 hover:text-white cursor-pointer"
            title="Close window"
            aria-label="Close window"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      {!minimized && (
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/70">
          {children}
        </div>
      )}

      {/* Corner Resize Handle */}
      {!minimized && (
        <div
          onPointerDown={(e) => startInteraction(e, 'resize')}
          title="Drag to resize window"
          className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize flex items-end justify-end p-1 text-slate-400 hover:text-slate-800"
        >
          <svg viewBox="0 0 12 12" className="w-3 h-3" aria-hidden="true">
            <path d="M11 2L2 11M11 6L6 11M11 10L10 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      )}
    </div>
  );
}
