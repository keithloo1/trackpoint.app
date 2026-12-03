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
  { id: 'lime', hex: 'rgba(230, 255, 43, 0.45)', swatch: '#E6FF2B', label: 'Lime' },
  { id: 'yellow', hex: 'rgba(253, 224, 71, 0.45)', swatch: '#FDE047', label: 'Yellow' },
  { id: 'pink', hex: 'rgba(251, 113, 133, 0.35)', swatch: '#FB7185', label: 'Rose' },
  { id: 'sky', hex: 'rgba(56, 189, 248, 0.35)', swatch: '#38BDF8', label: 'Sky' }
];

const STROKE_SIZES = [
  { id: 'fine', size: 2.2, label: 'Fine' },
  { id: 'medium', size: 4, label: 'Med' },
  { id: 'bold', size: 7, label: 'Bold' }
];

const CANVAS_W = 1200;
const CANVAS_H = 760;

export const getPaperBackgroundStyle = (paper = 'lined') => {
  if (paper === 'lined') {
    return {
      backgroundColor: '#FFFDF7',
      backgroundImage:
        'linear-gradient(to bottom, transparent 31px, rgba(11, 69, 80, 0.11) 32px)',
      backgroundSize: '100% 32px'
    };
  }
  if (paper === 'grid') {
    return {
      backgroundColor: '#FFFFFF',
      backgroundImage:
        'radial-gradient(rgba(11, 69, 80, 0.22) 1.25px, transparent 1.25px)',
      backgroundSize: '24px 24px'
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
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef(null);
  const lastPointRef = useRef(null);
  const midPointRef = useRef(null);
  const hasLoadedInitialRef = useRef(false);

  const [tool, setTool] = useState('pen'); // 'pen' | 'highlighter' | 'eraser'
  const [inkColor, setInkColor] = useState('#0B4550');
  const [highlightColor, setHighlightColor] = useState('rgba(230, 255, 43, 0.45)');
  const [strokeSize, setStrokeSize] = useState(4);
  const [pencilOnly, setPencilOnly] = useState(false);
  const [pencilDetected, setPencilDetected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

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

  // Load initial drawing once (or when switching notes)
  useEffect(() => {
    if (!hasLoadedInitialRef.current) {
      hasLoadedInitialRef.current = true;
      drawDataUrlToCanvas(value || '');
      setHistory([value || '']);
      setHistoryIdx(0);
    }
  }, [value, drawDataUrlToCanvas]);

  const exportCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return '';
    // Check if canvas is completely blank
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
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      pressure: e.pointerType === 'pen' ? Math.max(0.25, Math.min(1.4, (e.pressure || 0.5) * 1.45)) : 1
    };
  };

  const handlePointerDown = (e) => {
    // Auto-enable Apple Pencil palm rejection once a stylus touches the pad
    if (e.pointerType === 'pen' && !pencilDetected) {
      setPencilDetected(true);
      setPencilOnly(true);
    }

    // Palm rejection: ignore finger/palm touch when Apple Pencil Only mode is active
    if (pencilOnly && e.pointerType === 'touch') {
      return;
    }

    // Ignore secondary pointers while already drawing
    if (isDrawingRef.current) return;

    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {}

    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;

    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;
    midPointRef.current = pt;

    // Draw a crisp dot for single taps (e.g., dotting an "i" or period)
    const ctx = canvas.getContext('2d');
    ctx.save();
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, strokeSize * 2.5, 0, Math.PI * 2);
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
      ctx.arc(pt.x, pt.y, (strokeSize * pt.pressure) / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    if (pencilOnly && e.pointerType === 'touch') return;
    e.preventDefault();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    const list = events && events.length > 0 ? events : [e];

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

    for (const ev of list) {
      const pt = getCanvasPoint(ev);
      const last = lastPointRef.current || pt;
      const prevMid = midPointRef.current || last;
      const newMid = { x: (last.x + pt.x) / 2, y: (last.y + pt.y) / 2 };

      if (tool === 'eraser') {
        ctx.lineWidth = strokeSize * 5;
      } else if (tool === 'highlighter') {
        ctx.lineWidth = strokeSize * 5.2;
      } else {
        ctx.lineWidth = strokeSize * pt.pressure;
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
    if (!isDrawingRef.current || (e && activePointerIdRef.current !== e.pointerId)) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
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
    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F9F7F2] border-b border-gray-200 rounded-t-2xl select-none">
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
          onClick={() => setPencilOnly((v) => !v)}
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

  const canvasElement = (
    <div
      className={`relative w-full overflow-hidden ${isFullscreen ? 'flex-1' : 'h-[320px] sm:h-[420px] md:h-[480px]'} rounded-b-2xl`}
      style={getPaperBackgroundStyle(paper)}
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
          WebkitTouchCallout: 'none'
        }}
      />
      <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] font-bold text-[#0B4550]/45 bg-white/75 backdrop-blur-xs px-2 py-0.5 rounded-full">
        {pencilOnly ? '✏️ Apple Pencil Only (Palm Rejection On)' : '✏️ Write with Apple Pencil, stylus, or finger'}
      </div>
    </div>
  );

  if (isFullscreen) {
    return (
      <div className="fixed inset-0 z-[220] bg-white flex flex-col p-2 sm:p-4 animate-in fade-in duration-150">
        {toolbar}
        {canvasElement}
      </div>
    );
  }

  return (
    <div className="border border-gray-200 rounded-2xl shadow-xs overflow-hidden bg-white">
      {toolbar}
      {canvasElement}
    </div>
  );
}
