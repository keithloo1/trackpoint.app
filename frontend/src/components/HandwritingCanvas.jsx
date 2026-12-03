import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  PenTool, Highlighter, Eraser, Undo2, Redo2, Trash2,
  Maximize2, Minimize2, Hand, Sparkles, Grid, AlignJustify, Square,
  Plus, ChevronUp, ChevronDown
} from 'lucide-react';

const INK_COLORS = [
  { id: 'teal', hex: '#0B4550', label: 'BKYD Teal' },
  { id: 'black', hex: '#111827', label: 'Ink Black' },
  { id: 'blue', hex: '#2563EB', label: 'Blue' },
  { id: 'red', hex: '#DC2626', label: 'Red' },
  { id: 'green', hex: '#16A34A', label: 'Green' }
];

const HIGHLIGHT_COLORS = [
  { id: 'lime', hex: 'rgba(230, 255, 43, 0.42)', swatch: '#E6FF2B', label: 'Lime' },
  { id: 'yellow', hex: 'rgba(253, 224, 71, 0.42)', swatch: '#FDE047', label: 'Yellow' },
  { id: 'pink', hex: 'rgba(251, 113, 133, 0.35)', swatch: '#FB7185', label: 'Rose' },
  { id: 'sky', hex: 'rgba(56, 189, 248, 0.35)', swatch: '#38BDF8', label: 'Sky' }
];

const STROKE_SIZES = [
  { id: 'fine', size: 2.6, label: 'Fine' },
  { id: 'medium', size: 4.5, label: 'Med' },
  { id: 'bold', size: 7.5, label: 'Bold' }
];

// Infinite vertical page constants (1600px logical width, auto-grows vertically as you write!)
const CANVAS_W = 1600;
const INITIAL_H = 1100;
const GROW_STEP_H = 900;
const MAX_H = 8000;
const GROW_THRESHOLD = 280;

const isLikelyIPad = () => {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
};

export const getPaperBackgroundStyle = (paper = 'lined') => {
  if (paper === 'lined') {
    return {
      backgroundColor: '#FFFDF7',
      backgroundImage:
        'linear-gradient(to bottom, transparent 35px, rgba(11, 69, 80, 0.11) 36px)',
      backgroundSize: '100% 36px'
    };
  }
  if (paper === 'grid') {
    return {
      backgroundColor: '#FFFFFF',
      backgroundImage:
        'radial-gradient(rgba(11, 69, 80, 0.22) 1.25px, transparent 1.25px)',
      backgroundSize: '26px 26px'
    };
  }
  return { backgroundColor: '#FFFFFF' };
};

export default function HandwritingCanvas({
  value = '',
  paper = 'lined',
  onChange,
  onPaperChange
}) {
  const canvasRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const surfaceRef = useRef(null);

  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef(null);
  const activePointerTypeRef = useRef(null);
  const lastPointRef = useRef(null);
  const midPointRef = useRef(null);
  const lastWidthRef = useRef(4.5);
  const preStrokeSnapshotRef = useRef('');
  const hasLoadedInitialRef = useRef(false);
  const canvasHeightRef = useRef(INITIAL_H);

  // Two-finger scroll & tap-to-undo tracking
  const twoFingerRef = useRef({
    active: false,
    lastY: 0,
    totalMoved: 0,
    startTime: 0
  });

  // Right-edge 1-finger scroll rail drag tracking
  const railDragRef = useRef({ active: false, lastY: 0 });

  const [canvasHeight, setCanvasHeight] = useState(INITIAL_H);
  const [viewportWidth, setViewportWidth] = useState(800);
  const [tool, setTool] = useState('pen'); // 'pen' | 'highlighter' | 'eraser'
  const [lastDrawTool, setLastDrawTool] = useState('pen'); // remembers pen vs highlighter when toggling eraser
  const [inkColor, setInkColor] = useState('#0B4550');
  const [highlightColor, setHighlightColor] = useState('rgba(230, 255, 43, 0.42)');
  const [strokeSize, setStrokeSize] = useState(4.5);
  const [pencilOnly, setPencilOnly] = useState(() => {
    try {
      const saved = localStorage.getItem('trackpoint_pencil_only');
      if (saved !== null) return saved === 'true';
    } catch (e) {}
    return isLikelyIPad();
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [quickToast, setQuickToast] = useState('');

  const historyRef = useRef([]);
  const historyIdxRef = useRef(-1);
  useEffect(() => {
    historyRef.current = history;
    historyIdxRef.current = historyIdx;
  }, [history, historyIdx]);

  const showToast = useCallback((msg) => {
    setQuickToast(msg);
    setTimeout(() => {
      setQuickToast((prev) => (prev === msg ? '' : prev));
    }, 1100);
  }, []);

  const updatePencilOnly = useCallback((nextVal) => {
    setPencilOnly(nextVal);
    try {
      localStorage.setItem('trackpoint_pencil_only', String(nextVal));
    } catch (e) {}
  }, []);

  const selectTool = useCallback((nextTool) => {
    setTool(nextTool);
    if (nextTool === 'pen' || nextTool === 'highlighter') {
      setLastDrawTool(nextTool);
    }
  }, []);

  const toggleEraserQuick = useCallback(() => {
    setTool((curr) => {
      if (curr === 'eraser') {
        showToast(lastDrawTool === 'highlighter' ? 'Highlighter' : 'Pen');
        return lastDrawTool;
      }
      showToast('Eraser');
      return 'eraser';
    });
  }, [lastDrawTool, showToast]);

  // Keep canvas display height strictly proportional to logical height (1:1 aspect ratio, zero stretching!)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isFullscreen]);

  // Seamlessly grow canvas height downward while preserving 100% of existing ink in the same frame!
  const growCanvasHeight = useCallback((targetHeight) => {
    const clamped = Math.min(MAX_H, Math.max(INITIAL_H, Math.round(targetHeight)));
    if (clamped <= canvasHeightRef.current) return false;

    const canvas = canvasRef.current;
    if (canvas) {
      const temp = document.createElement('canvas');
      temp.width = CANVAS_W;
      temp.height = canvas.height;
      temp.getContext('2d').drawImage(canvas, 0, 0);

      canvas.height = clamped;
      canvas.getContext('2d').drawImage(temp, 0, 0);
    }

    canvasHeightRef.current = clamped;
    setCanvasHeight(clamped);
    return true;
  }, []);

  const pushSnapshot = useCallback((dataUrl) => {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdxRef.current + 1);
      const next = [...sliced, dataUrl].slice(-25);
      historyIdxRef.current = next.length - 1;
      setHistoryIdx(next.length - 1);
      return next;
    });
  }, []);

  const drawDataUrlToCanvas = useCallback((dataUrl) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!dataUrl) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const img = new Image();
    img.onload = () => {
      // Scale proportionally to CANVAS_W so legacy or multi-page notes never distort
      const scaledH = Math.round((img.naturalHeight / (img.naturalWidth || CANVAS_W)) * CANVAS_W);
      const neededH = Math.min(MAX_H, Math.max(INITIAL_H, scaledH + 260));
      if (canvas.height !== neededH) {
        canvas.height = neededH;
        canvasHeightRef.current = neededH;
        setCanvasHeight(neededH);
      }
      const freshCtx = canvas.getContext('2d');
      freshCtx.clearRect(0, 0, CANVAS_W, canvas.height);
      freshCtx.drawImage(img, 0, 0, CANVAS_W, scaledH);
    };
    img.src = dataUrl;
  }, []);

  // Load initial drawing once (and set initial canvas dimensions imperatively so React re-renders never clear ink!)
  useEffect(() => {
    if (!hasLoadedInitialRef.current) {
      hasLoadedInitialRef.current = true;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = CANVAS_W;
        canvas.height = INITIAL_H;
      }
      drawDataUrlToCanvas(value || '');
      setHistory([value || '']);
      setHistoryIdx(0);
    }
  }, [value, drawDataUrlToCanvas]);

  // Export trimmed ink image (crops unused blank pages below the lowest stroke to keep saves tiny & fast!)
  const exportCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return '';
    const w = CANVAS_W;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;

    let maxY = -1;
    // Scan from bottom row upward for fastest detection
    for (let y = h - 1; y >= 0; y--) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x += 2) {
        if (data[rowOffset + x * 4 + 3] !== 0) {
          maxY = y;
          break;
        }
      }
      if (maxY !== -1) break;
    }

    if (maxY === -1) return '';

    const cropH = Math.min(h, Math.max(INITIAL_H, maxY + 200));
    if (cropH === h) {
      return canvas.toDataURL('image/png');
    }
    const out = document.createElement('canvas');
    out.width = w;
    out.height = cropH;
    out.getContext('2d').drawImage(canvas, 0, 0, w, cropH, 0, 0, w, cropH);
    return out.toDataURL('image/png');
  }, []);

  const handleUndo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    const nextIdx = historyIdxRef.current - 1;
    const snap = historyRef.current[nextIdx] || '';
    historyIdxRef.current = nextIdx;
    setHistoryIdx(nextIdx);
    drawDataUrlToCanvas(snap);
    if (onChange) onChange(snap);
    showToast('Undo');
  }, [drawDataUrlToCanvas, onChange, showToast]);

  const handleRedo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    const nextIdx = historyIdxRef.current + 1;
    const snap = historyRef.current[nextIdx] || '';
    historyIdxRef.current = nextIdx;
    setHistoryIdx(nextIdx);
    drawDataUrlToCanvas(snap);
    if (onChange) onChange(snap);
    showToast('Redo');
  }, [drawDataUrlToCanvas, onChange, showToast]);

  // NATIVE iPadOS TOUCH ENGINE:
  // • 1-finger / palm touch: blocked (preventDefault) -> ZERO text selection, ZERO accidental scroll, ZERO palm smudge!
  // • 2-finger drag: smooth infinite vertical scrolling (just like GoodNotes / Procreate)!
  // • 2-finger quick tap: instant Undo!
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    const onTouchStart = (e) => {
      if (e.cancelable) e.preventDefault();
      if (e.touches.length === 2) {
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        twoFingerRef.current = {
          active: true,
          lastY: midY,
          totalMoved: 0,
          startTime: Date.now()
        };
      } else if (e.touches.length > 2) {
        twoFingerRef.current.active = false;
      }
    };

    const onTouchMove = (e) => {
      if (e.cancelable) e.preventDefault();
      if (e.touches.length === 2 && twoFingerRef.current.active) {
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const dy = twoFingerRef.current.lastY - midY;
        const scroller = scrollContainerRef.current;
        if (scroller) {
          scroller.scrollTop += dy;
        }
        twoFingerRef.current.lastY = midY;
        twoFingerRef.current.totalMoved += Math.abs(dy);
      }
    };

    const onTouchEnd = (e) => {
      if (e.cancelable) e.preventDefault();
      if (twoFingerRef.current.active && e.touches.length === 0) {
        const elapsed = Date.now() - twoFingerRef.current.startTime;
        const moved = twoFingerRef.current.totalMoved;
        twoFingerRef.current.active = false;
        // Quick 2-finger tap -> Undo!
        if (elapsed < 260 && moved < 14) {
          handleUndo();
        }
      }
    };

    const blockSelection = (e) => {
      e.preventDefault();
    };

    surface.addEventListener('touchstart', onTouchStart, { passive: false });
    surface.addEventListener('touchmove', onTouchMove, { passive: false });
    surface.addEventListener('touchend', onTouchEnd, { passive: false });
    surface.addEventListener('touchcancel', onTouchEnd, { passive: false });
    surface.addEventListener('gesturestart', blockSelection, { passive: false });
    surface.addEventListener('gesturechange', blockSelection, { passive: false });
    surface.addEventListener('selectstart', blockSelection);
    surface.addEventListener('contextmenu', blockSelection);

    return () => {
      surface.removeEventListener('touchstart', onTouchStart);
      surface.removeEventListener('touchmove', onTouchMove);
      surface.removeEventListener('touchend', onTouchEnd);
      surface.removeEventListener('touchcancel', onTouchEnd);
      surface.removeEventListener('gesturestart', blockSelection);
      surface.removeEventListener('gesturechange', blockSelection);
      surface.removeEventListener('selectstart', blockSelection);
      surface.removeEventListener('contextmenu', blockSelection);
    };
  }, [handleUndo]);

  // Lock page selection & body scroll during fullscreen iPad writing
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    const prevUserSelect = document.body.style.userSelect;
    const prevWebkitSelect = document.body.style.webkitUserSelect;
    const prevWebkitCallout = document.body.style.webkitTouchCallout;

    document.body.style.overflow = 'hidden';
    document.body.style.userSelect = 'none';
    document.body.style.webkitUserSelect = 'none';
    document.body.style.webkitTouchCallout = 'none';
    try {
      window.getSelection()?.removeAllRanges();
    } catch (e) {}

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.userSelect = prevUserSelect;
      document.body.style.webkitUserSelect = prevWebkitSelect;
      document.body.style.webkitTouchCallout = prevWebkitCallout;
    };
  }, [isFullscreen]);

  const getCanvasPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = canvas.height / rect.height;
    const rawPressure = typeof e.pressure === 'number' && e.pressure > 0 ? e.pressure : 0.5;
    const pressureFactor = e.pointerType === 'pen' ? 0.72 + Math.min(1, rawPressure) * 0.55 : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      pressureFactor
    };
  };

  const isPalmContact = (e) => {
    if (e.pointerType !== 'touch') return false;
    const w = e.width || 0;
    const h = e.height || 0;
    return w > 28 || h > 28;
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      window.getSelection()?.removeAllRanges();
    } catch (err) {}

    if (e.pointerType === 'pen' && !pencilOnly) {
      updatePencilOnly(true);
    }

    // Strict palm rejection
    if (e.pointerType === 'touch' && (pencilOnly || isPalmContact(e))) {
      return;
    }

    // Prioritize Apple Pencil over any stray finger touch
    if (isDrawingRef.current) {
      if (e.pointerType === 'pen' && activePointerTypeRef.current === 'touch') {
        drawDataUrlToCanvas(preStrokeSnapshotRef.current || '');
        isDrawingRef.current = false;
        activePointerIdRef.current = null;
      } else {
        return;
      }
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    preStrokeSnapshotRef.current = historyRef.current[historyIdxRef.current] || '';

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}

    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    activePointerTypeRef.current = e.pointerType;

    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    midPointRef.current = pt;
    lastWidthRef.current = strokeSize * pt.pressureFactor;

    const ctx = canvas.getContext('2d');
    ctx.save();
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, strokeSize * 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = highlightColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, strokeSize * 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, lastWidthRef.current / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const handlePointerMove = (e) => {
    e.preventDefault();
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    if (e.pointerType === 'touch' && (pencilOnly || isPalmContact(e))) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let rawEvents = [e];
    if (typeof e.getCoalescedEvents === 'function') {
      try {
        const coalesced = e.getCoalescedEvents();
        if (
          coalesced &&
          coalesced.length > 0 &&
          coalesced.every((ce) => typeof ce.clientX === 'number' && (ce.clientX !== 0 || ce.clientY !== 0))
        ) {
          rawEvents = coalesced;
        }
      } catch (err) {
        rawEvents = [e];
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else if (tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = highlightColor;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = inkColor;
    }

    for (const ev of rawEvents) {
      const pt = getCanvasPoint(ev);
      const last = lastPointRef.current || pt;

      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (dx * dx + dy * dy < 2.0) continue;

      const prevMid = midPointRef.current || last;
      const newMid = { x: (last.x + pt.x) / 2, y: (last.y + pt.y) / 2 };

      if (tool === 'eraser') {
        ctx.lineWidth = strokeSize * 5.6;
      } else if (tool === 'highlighter') {
        ctx.lineWidth = strokeSize * 5.2;
      } else {
        const targetW = strokeSize * pt.pressureFactor;
        const smoothedW = lastWidthRef.current * 0.7 + targetW * 0.3;
        lastWidthRef.current = smoothedW;
        ctx.lineWidth = smoothedW;
      }

      ctx.beginPath();
      ctx.moveTo(prevMid.x, prevMid.y);
      ctx.quadraticCurveTo(last.x, last.y, newMid.x, newMid.y);
      ctx.stroke();

      lastPointRef.current = pt;
      midPointRef.current = newMid;
    }

    ctx.restore();
  };

  const finishStroke = (e) => {
    if (e && e.cancelable) e.preventDefault();
    if (!isDrawingRef.current || (e && activePointerIdRef.current !== e.pointerId)) return;

    let finalY = lastPointRef.current?.y || 0;

    if (e && lastPointRef.current && midPointRef.current) {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const pt = getCanvasPoint(e);
        finalY = Math.max(finalY, pt.y);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (tool === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.strokeStyle = 'rgba(0,0,0,1)';
          ctx.lineWidth = strokeSize * 5.6;
        } else if (tool === 'highlighter') {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = highlightColor;
          ctx.lineWidth = strokeSize * 5.2;
        } else {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = inkColor;
          ctx.lineWidth = lastWidthRef.current;
        }
        ctx.beginPath();
        ctx.moveTo(midPointRef.current.x, midPointRef.current.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;
    lastPointRef.current = null;
    midPointRef.current = null;

    // INFINITE PAGE: If you wrote near the bottom edge, seamlessly add +900px of fresh paper!
    if (finalY > canvasHeightRef.current - GROW_THRESHOLD && canvasHeightRef.current < MAX_H) {
      const grew = growCanvasHeight(canvasHeightRef.current + GROW_STEP_H);
      if (grew) showToast('Page extended ↓');
    }

    const exported = exportCanvas();
    pushSnapshot(exported);
    if (onChange) onChange(exported);
  };

  const handleClear = () => {
    if (!window.confirm('Clear this handwritten page?')) return;
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.height = INITIAL_H;
      canvasHeightRef.current = INITIAL_H;
      setCanvasHeight(INITIAL_H);
      canvas.getContext('2d').clearRect(0, 0, CANVAS_W, INITIAL_H);
    }
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
    pushSnapshot('');
    if (onChange) onChange('');
  };

  const handleManualExtend = () => {
    const grew = growCanvasHeight(canvasHeightRef.current + GROW_STEP_H);
    if (grew) {
      showToast('More space added ↓');
      setTimeout(() => {
        const scroller = scrollContainerRef.current;
        if (scroller) scroller.scrollBy({ top: 320, behavior: 'smooth' });
      }, 40);
    }
  };

  const scrollByStep = (delta) => {
    const scroller = scrollContainerRef.current;
    if (scroller) scroller.scrollBy({ top: delta, behavior: 'smooth' });
  };

  const activeSwatches = tool === 'highlighter' ? HIGHLIGHT_COLORS : INK_COLORS;
  // Exact 1:1 proportional CSS height so ink never stretches between inline & fullscreen
  const displayHeightPx = Math.max(420, Math.round((viewportWidth / CANVAS_W) * canvasHeight));

  const toolbar = (
    <div
      className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F9F7F2] border-b border-gray-200 rounded-t-2xl select-none shrink-0"
      style={{ WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
    >
      {/* Left: Tools */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <div className="flex items-center bg-white p-1 rounded-xl border border-gray-200 gap-1">
          <button
            type="button"
            onClick={() => selectTool('pen')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 transition-all cursor-pointer ${
              tool === 'pen' ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D] hover:text-[#0B4550]'
            }`}
            title="Pen"
          >
            <PenTool size={14} />
            <span className="hidden sm:inline">Pen</span>
          </button>
          <button
            type="button"
            onClick={() => selectTool('highlighter')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 transition-all cursor-pointer ${
              tool === 'highlighter' ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D] hover:text-[#0B4550]'
            }`}
            title="Highlighter"
          >
            <Highlighter size={14} />
            <span className="hidden sm:inline">Highlight</span>
          </button>
          <button
            type="button"
            onClick={() => selectTool('eraser')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1 transition-all cursor-pointer ${
              tool === 'eraser' ? 'bg-rose-600 text-white' : 'text-[#898A8D] hover:text-[#0B4550]'
            }`}
            title="Eraser"
          >
            <Eraser size={14} />
            <span className="hidden sm:inline">Eraser</span>
          </button>
        </div>

        {/* Color Swatches */}
        {tool !== 'eraser' && (
          <div className="flex items-center gap-1.5 bg-white px-2 py-1.5 rounded-xl border border-gray-200">
            {activeSwatches.map((c) => {
              const isSelected = tool === 'highlighter' ? highlightColor === c.hex : inkColor === c.hex;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => (tool === 'highlighter' ? setHighlightColor(c.hex) : setInkColor(c.hex))}
                  className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                    isSelected ? 'scale-125 border-[#0B4550] ring-2 ring-[#E6FF2B]' : 'border-gray-200'
                  }`}
                  style={{ backgroundColor: c.swatch || c.hex }}
                  title={c.label}
                />
              );
            })}
          </div>
        )}

        {/* Stroke Sizes */}
        <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-xl border border-gray-200">
          {STROKE_SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStrokeSize(s.size)}
              className={`px-2 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
                strokeSize === s.size ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D] hover:text-[#0B4550]'
              }`}
              title={`${s.label} tip`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {quickToast && (
          <span className="px-2.5 py-1 rounded-full bg-[#0B4550] text-[#E6FF2B] text-[10px] font-black animate-in fade-in duration-150">
            {quickToast}
          </span>
        )}
      </div>

      {/* Right: Paper, Apple Pencil Palm Rejection, Undo/Redo, Fullscreen */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {/* Paper Style */}
        <div className="flex items-center bg-white p-1 rounded-xl border border-gray-200 gap-0.5">
          {[
            { id: 'lined', icon: <AlignJustify size={13} />, label: 'Ruled lines' },
            { id: 'grid', icon: <Grid size={13} />, label: 'Dot grid' },
            { id: 'blank', icon: <Square size={13} />, label: 'Blank paper' }
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPaperChange && onPaperChange(p.id)}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                paper === p.id ? 'bg-[#0B4550] text-[#E6FF2B]' : 'text-[#898A8D] hover:text-[#0B4550]'
              }`}
              title={p.label}
            >
              {p.icon}
            </button>
          ))}
        </div>

        {/* Palm Rejection Toggle */}
        <button
          type="button"
          onClick={() => updatePencilOnly(!pencilOnly)}
          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 border transition-all cursor-pointer ${
            pencilOnly
              ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550]'
              : 'bg-white text-[#898A8D] border-gray-200 hover:text-[#0B4550]'
          }`}
          title="Pencil Only ignores palm touches. Use 2 fingers to scroll, 2-finger tap to undo."
        >
          {pencilOnly ? <Sparkles size={13} /> : <Hand size={13} />}
          <span>{pencilOnly ? 'Pencil Only' : 'Touch + Pencil'}</span>
        </button>

        {/* Undo / Redo / Clear */}
        <div className="flex items-center bg-white p-1 rounded-xl border border-gray-200 gap-0.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIdx <= 0}
            className="p-1.5 rounded-lg text-[#0B4550] hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
            title="Undo (or 2-finger tap)"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIdx >= history.length - 1}
            className="p-1.5 rounded-lg text-[#0B4550] hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
            title="Redo"
          >
            <Redo2 size={14} />
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
            title="Clear canvas"
          >
            <Trash2 size={14} />
          </button>
        </div>

        {/* Fullscreen iPad Mode */}
        <button
          type="button"
          onClick={() => setIsFullscreen((v) => !v)}
          className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-[#0B4550] hover:bg-[#0B4550] hover:text-[#E6FF2B] text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer"
          title={isFullscreen ? 'Exit fullscreen writing' : 'Expand fullscreen for iPad writing'}
        >
          {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          <span className="hidden sm:inline">{isFullscreen ? 'Done Writing' : 'Full Screen'}</span>
        </button>
      </div>
    </div>
  );

  // Scrollable infinite viewport with floating thumb Pen⇄Eraser toggle + right-edge scroll controls
  const canvasElement = (
    <div
      className={`relative w-full overflow-hidden select-none rounded-b-2xl ${
        isFullscreen ? 'flex-1 min-h-0' : 'h-[360px] sm:h-[440px] md:h-[500px]'
      }`}
      style={{
        WebkitUserSelect: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent'
      }}
    >
      {/* Scrollable Vertical Infinite Container */}
      <div
        ref={scrollContainerRef}
        className="w-full h-full overflow-y-auto overflow-x-hidden relative"
        style={{
          WebkitOverflowScrolling: 'touch',
          WebkitUserSelect: 'none',
          userSelect: 'none',
          WebkitTouchCallout: 'none'
        }}
      >
        <div
          ref={surfaceRef}
          className="relative w-full select-none"
          style={{
            ...getPaperBackgroundStyle(paper),
            height: `${displayHeightPx}px`,
            touchAction: 'none',
            WebkitUserSelect: 'none',
            userSelect: 'none',
            WebkitTouchCallout: 'none',
            WebkitTapHighlightColor: 'transparent'
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="w-full h-full block cursor-crosshair"
            style={{
              touchAction: 'none',
              WebkitUserSelect: 'none',
              userSelect: 'none',
              WebkitTouchCallout: 'none',
              WebkitTapHighlightColor: 'transparent'
            }}
          />
        </div>

        {/* Bottom "+ Add More Space" Footer Strip (outside writing canvas, easy tap) */}
        {canvasHeight < MAX_H && (
          <div className="w-full py-3 bg-[#F9F7F2] border-t border-gray-200 flex justify-center">
            <button
              type="button"
              onClick={handleManualExtend}
              className="px-4 py-1.5 rounded-full bg-white hover:bg-[#0B4550] text-[#0B4550] hover:text-[#E6FF2B] border border-gray-200 text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <Plus size={14} strokeWidth={3} /> Add More Writing Space
            </button>
          </div>
        )}
      </div>

      {/* LEFT-EDGE THUMB QUICK-SWITCH: 1-Tap Pen ⇄ Eraser + Undo (icon-only, zero selectable text!) */}
      <div
        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2 select-none"
        style={{ WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' }}
      >
        <button
          type="button"
          onClick={toggleEraserQuick}
          className={`w-11 h-11 rounded-2xl shadow-lg border-2 flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
            tool === 'eraser'
              ? 'bg-rose-600 text-white border-white'
              : 'bg-[#0B4550] text-[#E6FF2B] border-white'
          }`}
          title="Quick switch Pen ⇄ Eraser"
          aria-label="Toggle Pen and Eraser"
        >
          {tool === 'eraser' ? <Eraser size={19} /> : <PenTool size={19} />}
        </button>

        <button
          type="button"
          onClick={handleUndo}
          disabled={historyIdx <= 0}
          className="w-11 h-11 rounded-2xl bg-white/95 text-[#0B4550] border border-gray-200 shadow-md flex items-center justify-center active:scale-90 disabled:opacity-30 transition-all cursor-pointer"
          title="Undo (or 2-finger tap)"
          aria-label="Undo"
        >
          <Undo2 size={18} />
        </button>
      </div>

      {/* RIGHT-EDGE 1-FINGER SCROLL CONTROLS (drag handle or tap Up/Down — palm-safe!) */}
      <div
        className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1.5 bg-white/90 backdrop-blur-xs border border-gray-200 rounded-full p-1 shadow-md select-none"
        style={{
          touchAction: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none',
          WebkitTouchCallout: 'none'
        }}
        onPointerDown={(e) => {
          if (e.target.closest('button')) return;
          e.preventDefault();
          e.stopPropagation();
          railDragRef.current = { active: true, lastY: e.clientY };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
        }}
        onPointerMove={(e) => {
          if (!railDragRef.current.active) return;
          e.preventDefault();
          const dy = e.clientY - railDragRef.current.lastY;
          railDragRef.current.lastY = e.clientY;
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop += dy * 2.5;
          }
        }}
        onPointerUp={() => {
          railDragRef.current.active = false;
        }}
        onPointerCancel={() => {
          railDragRef.current.active = false;
        }}
      >
        <button
          type="button"
          onClick={() => scrollByStep(-280)}
          className="w-8 h-8 rounded-full bg-[#F9F7F2] hover:bg-[#0B4550] text-[#0B4550] hover:text-[#E6FF2B] flex items-center justify-center transition-all active:scale-90 cursor-pointer"
          title="Scroll Up"
          aria-label="Scroll Up"
        >
          <ChevronUp size={16} />
        </button>
        <div
          className="w-1.5 h-8 rounded-full bg-[#0B4550]/25 my-0.5 cursor-ns-resize"
          title="Drag to scroll page"
        />
        <button
          type="button"
          onClick={() => scrollByStep(280)}
          className="w-8 h-8 rounded-full bg-[#F9F7F2] hover:bg-[#0B4550] text-[#0B4550] hover:text-[#E6FF2B] flex items-center justify-center transition-all active:scale-90 cursor-pointer"
          title="Scroll Down"
          aria-label="Scroll Down"
        >
          <ChevronDown size={16} />
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[220] bg-white flex flex-col p-2 sm:p-4 select-none animate-in fade-in duration-150'
          : 'border border-gray-200 rounded-2xl shadow-xs overflow-hidden bg-white select-none'
      }
      style={{
        touchAction: isFullscreen ? 'none' : undefined,
        WebkitUserSelect: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none'
      }}
    >
      {toolbar}
      {canvasElement}
    </div>
  );
}
