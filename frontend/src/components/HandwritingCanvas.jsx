import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  PenTool, Highlighter, Eraser, Undo2, Redo2, Trash2,
  Maximize2, Minimize2, Hand, Sparkles, Grid, AlignJustify, Square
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
  { id: 'fine', size: 3, label: 'Fine' },
  { id: 'medium', size: 5.2, label: 'Med' },
  { id: 'bold', size: 8.5, label: 'Bold' }
];

// High-resolution Retina canvas backing store for razor-sharp iPad Apple Pencil ink
const CANVAS_W = 1920;
const CANVAS_H = 1280;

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
  const surfaceRef = useRef(null);
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef(null);
  const activePointerTypeRef = useRef(null);
  const lastPointRef = useRef(null);
  const midPointRef = useRef(null);
  const lastWidthRef = useRef(5.2);
  const preStrokeSnapshotRef = useRef('');
  const hasLoadedInitialRef = useRef(false);

  const [tool, setTool] = useState('pen'); // 'pen' | 'highlighter' | 'eraser'
  const [inkColor, setInkColor] = useState('#0B4550');
  const [highlightColor, setHighlightColor] = useState('rgba(230, 255, 43, 0.42)');
  const [strokeSize, setStrokeSize] = useState(5.2);
  const [pencilOnly, setPencilOnly] = useState(() => {
    try {
      const saved = localStorage.getItem('trackpoint_pencil_only');
      if (saved !== null) return saved === 'true';
    } catch (e) {}
    // Default to Apple Pencil palm rejection ON for iPad users
    return isLikelyIPad();
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const updatePencilOnly = useCallback((nextVal) => {
    setPencilOnly(nextVal);
    try {
      localStorage.setItem('trackpoint_pencil_only', String(nextVal));
    } catch (e) {}
  }, []);

  const pushSnapshot = useCallback((dataUrl) => {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      const next = [...sliced, dataUrl].slice(-25);
      setHistoryIdx(next.length - 1);
      return next;
    });
  }, [historyIdx]);

  const drawDataUrlToCanvas = useCallback((dataUrl) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
    };
    img.src = dataUrl;
  }, []);

  // Load initial drawing once
  useEffect(() => {
    if (!hasLoadedInitialRef.current) {
      hasLoadedInitialRef.current = true;
      drawDataUrlToCanvas(value || '');
      setHistory([value || '']);
      setHistoryIdx(0);
    }
  }, [value, drawDataUrlToCanvas]);

  // CRITICAL iPadOS SAFARI FIX:
  // Attach native non-passive touch/gesture/selection blockers directly to the writing surface.
  // Without { passive: false }, resting a palm on iPad triggers iOS text selection ("highlighting"),
  // magnifying loupe, callout menus, and steals frames from Apple Pencil.
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    const blockNativeTouch = (e) => {
      if (e.cancelable) e.preventDefault();
    };
    const blockSelection = (e) => {
      e.preventDefault();
    };

    surface.addEventListener('touchstart', blockNativeTouch, { passive: false });
    surface.addEventListener('touchmove', blockNativeTouch, { passive: false });
    surface.addEventListener('touchend', blockNativeTouch, { passive: false });
    surface.addEventListener('touchcancel', blockNativeTouch, { passive: false });
    surface.addEventListener('gesturestart', blockNativeTouch, { passive: false });
    surface.addEventListener('gesturechange', blockNativeTouch, { passive: false });
    surface.addEventListener('selectstart', blockSelection);
    surface.addEventListener('contextmenu', blockSelection);

    return () => {
      surface.removeEventListener('touchstart', blockNativeTouch);
      surface.removeEventListener('touchmove', blockNativeTouch);
      surface.removeEventListener('touchend', blockNativeTouch);
      surface.removeEventListener('touchcancel', blockNativeTouch);
      surface.removeEventListener('gesturestart', blockNativeTouch);
      surface.removeEventListener('gesturechange', blockNativeTouch);
      surface.removeEventListener('selectstart', blockSelection);
      surface.removeEventListener('contextmenu', blockSelection);
    };
  }, [isFullscreen]);

  // While writing in fullscreen on iPad, lock page selection & scroll completely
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

  const exportCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return '';
    const ctx = canvas.getContext('2d');
    const pixels = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
    let hasInk = false;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] !== 0) {
        hasInk = true;
        break;
      }
    }
    return hasInk ? canvas.toDataURL('image/png') : '';
  }, []);

  const getCanvasPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    const rawPressure = typeof e.pressure === 'number' && e.pressure > 0 ? e.pressure : 0.5;
    // Gentle, natural Apple Pencil pressure curve (avoids harsh thick/thin jumps)
    const pressureFactor = e.pointerType === 'pen' ? 0.72 + Math.min(1, rawPressure) * 0.55 : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      pressureFactor
    };
  };

  const isPalmContact = (e) => {
    if (e.pointerType !== 'touch') return false;
    // Large contact area on iPad glass = wrist/palm resting on screen
    const w = e.width || 0;
    const h = e.height || 0;
    return w > 28 || h > 28;
  };

  const handlePointerDown = (e) => {
    // Always prevent default browser selection/callout on the canvas
    e.preventDefault();
    e.stopPropagation();

    try {
      window.getSelection()?.removeAllRanges();
    } catch (err) {}

    // Auto-enable Apple Pencil palm rejection the first time a stylus touches down
    if (e.pointerType === 'pen' && !pencilOnly) {
      updatePencilOnly(true);
    }

    // Strict palm rejection: swallow all touch events in Pencil Only mode,
    // and also reject large palm contacts even in Touch + Pencil mode
    if (e.pointerType === 'touch' && (pencilOnly || isPalmContact(e))) {
      return;
    }

    // If a real Apple Pencil lands while a stray finger/palm touch was somehow active,
    // immediately revert that stray touch stroke and prioritize the Apple Pencil!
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

    // Remember current snapshot in case a stray touch needs reverting when Pencil lands
    preStrokeSnapshotRef.current = history[historyIdx] || '';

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

    // Draw initial dot for crisp i-dots, periods, and taps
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

    // Safely read coalesced events (guards against iPadOS Safari zeroed-coordinate bug)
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

      // Ignore sub-pixel micro-jitter so slow curves stay silky smooth
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      if (dx * dx + dy * dy < 2.2) continue;

      const prevMid = midPointRef.current || last;
      const newMid = { x: (last.x + pt.x) / 2, y: (last.y + pt.y) / 2 };

      if (tool === 'eraser') {
        ctx.lineWidth = strokeSize * 5.6;
      } else if (tool === 'highlighter') {
        ctx.lineWidth = strokeSize * 5.2;
      } else {
        // Exponential width smoothing for natural Apple Notes–like calligraphy feel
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

    // Draw final segment to the exact lift-off point so letters don't clip short
    if (e && lastPointRef.current && midPointRef.current) {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const pt = getCanvasPoint(e);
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

    const exported = exportCanvas();
    pushSnapshot(exported);
    if (onChange) onChange(exported);
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    const snap = history[nextIdx] || '';
    setHistoryIdx(nextIdx);
    drawDataUrlToCanvas(snap);
    if (onChange) onChange(snap);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    const snap = history[nextIdx] || '';
    setHistoryIdx(nextIdx);
    drawDataUrlToCanvas(snap);
    if (onChange) onChange(snap);
  };

  const handleClear = () => {
    if (!window.confirm('Clear this handwritten page?')) return;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    }
    pushSnapshot('');
    if (onChange) onChange('');
  };

  const activeSwatches = tool === 'highlighter' ? HIGHLIGHT_COLORS : INK_COLORS;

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
            onClick={() => setTool('pen')}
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
            onClick={() => setTool('highlighter')}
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
            onClick={() => setTool('eraser')}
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

        {/* Palm Rejection Toggle (Apple Pencil Only) */}
        <button
          type="button"
          onClick={() => updatePencilOnly(!pencilOnly)}
          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 border transition-all cursor-pointer ${
            pencilOnly
              ? 'bg-[#0B4550] text-[#E6FF2B] border-[#0B4550]'
              : 'bg-white text-[#898A8D] border-gray-200 hover:text-[#0B4550]'
          }`}
          title="Ignore finger/palm touches so you can rest your hand on your iPad while writing with Apple Pencil"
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
            title="Undo"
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

  // Notice: ZERO text elements inside the writing surface so iPadOS can never highlight anything!
  const canvasElement = (
    <div
      ref={surfaceRef}
      className={`relative w-full overflow-hidden select-none ${
        isFullscreen ? 'flex-1' : 'aspect-[3/2] min-h-[300px] max-h-[520px]'
      } rounded-b-2xl`}
      style={{
        ...getPaperBackgroundStyle(paper),
        touchAction: 'none',
        WebkitUserSelect: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent'
      }}
    >
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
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
