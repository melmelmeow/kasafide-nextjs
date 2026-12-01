"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BookmarkCheck,
  Check,
  ChevronDown,
  Eraser,
  ImageUp,
  PenLine,
  Trash2,
  Type as TypeIcon,
  Undo2,
} from "lucide-react";

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

const SOFT = { type: "spring", stiffness: 300, damping: 30 } as const;

export type SignatureMethod = "draw" | "type" | "upload" | "saved";

export interface SignatureResult {
  method: SignatureMethod;
  png: string;
  svg?: string;
  name?: string;
  color: string;
  signedAt: Date;
}

export interface SavedSignature {
  id: string;
  png: string;
  svg?: string;
  label?: string;
  name?: string;
}

export interface Typeface {
  name: string;
  family: string;
}

export interface Ink {
  name: string;
  value: string;
}

export interface SignaturePadProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onSelect" | "onChange"> {
  signerName?: string;
  consent?: string;
  defaultMethod?: SignatureMethod;
  typefaces?: Typeface[];
  inks?: Ink[];
  saved?: SavedSignature[];
  onSaveSignature?: (signature: SavedSignature) => void;
  onDeleteSignature?: (id: string) => void;
  loadFonts?: boolean;
  /** Fires automatically whenever a valid signature is drawn, typed, uploaded, or selected. */
  onChange?: (result: SignatureResult | null) => void;
  /** Optional alias if a parent expects onAccept. */
  onAccept?: (result: SignatureResult | null) => void;
}

const DEFAULT_TYPEFACES: Typeface[] = [
  { name: "Caveat", family: '"Caveat", cursive' },
  { name: "Dancing Script", family: '"Dancing Script", cursive' },
  { name: "Great Vibes", family: '"Great Vibes", cursive' },
  { name: "Sacramento", family: '"Sacramento", cursive' },
  { name: "Homemade Apple", family: '"Homemade Apple", cursive' },
];

const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Dancing+Script:wght@600&family=Great+Vibes&family=Sacramento&family=Homemade+Apple&display=swap";

const DEFAULT_INKS: Ink[] = [
  { name: "Ink", value: "#1f1635" },
  { name: "Violet", value: "#7c3aed" },
  { name: "Coral", value: "#ff8a65" },
];

const DEFAULT_CONSENT =
  "By signing this document with an electronic signature, I agree that such signature is as valid as a handwritten signature to the extent allowed by local law.";

function useSigningFonts(enabled: boolean) {
  React.useEffect(() => {
    if (!enabled || typeof document === "undefined") return;
    if (document.querySelector('link[data-signature-faces="true"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONT_HREF;
    link.setAttribute("data-signature-faces", "true");
    document.head.appendChild(link);
  }, [enabled]);
}

function toRgb(css: string): [number, number, number] | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

const relLuminance = ([r, g, b]: [number, number, number]) =>
  (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

function inkOnScreen(color: string, dark: boolean): string {
  if (!dark) return color;
  const rgb = toRgb(color);
  if (!rgb || relLuminance(rgb) > 0.5) return color;
  const mix = (v: number) => Math.round(v + (255 - v) * 0.75);
  return `rgb(${mix(rgb[0])} ${mix(rgb[1])} ${mix(rgb[2])})`;
}

function useOnDark(ref: React.RefObject<HTMLElement | null>) {
  const [dark, setDark] = React.useState(true);

  React.useEffect(() => {
    const read = () => {
      const el = ref.current;
      if (!el) return;
      const themeAttr = document.documentElement.getAttribute("data-theme");
      if (themeAttr === "dark") {
        setDark((prev) => (prev === true ? prev : true));
        return;
      }
      if (themeAttr === "light") {
        setDark((prev) => (prev === false ? prev : false));
        return;
      }
      const rgb = toRgb(getComputedStyle(el).backgroundColor);
      if (!rgb) return;
      const nextDark = relLuminance(rgb) < 0.5;
      setDark((prev) => (prev === nextDark ? prev : nextDark));
    };

    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener?.("change", read);
    return () => {
      mo.disconnect();
      mq.removeEventListener?.("change", read);
    };
  }, [ref]);

  return dark;
}

interface Pt {
  x: number;
  y: number;
  p: number;
}

export interface Stroke {
  points: Pt[];
  color: string;
  size: number;
}

const num = (n: number) => Math.round(n * 100) / 100;

function smooth(points: Pt[]): Pt[] {
  if (points.length < 3) return points;
  const out: Pt[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    out.push({
      x: (a.x + b.x * 2 + c.x) / 4,
      y: (a.y + b.y * 2 + c.y) / 4,
      p: (a.p + b.p * 2 + c.p) / 4,
    });
  }
  out.push(points[points.length - 1]);
  return out;
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

function side(points: Array<[number, number]>, continued = false): string {
  const [first, ...rest] = points;
  let d = `${continued ? "L" : "M"} ${num(first[0])} ${num(first[1])}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i];
    const [nx, ny] = rest[i + 1];
    d += ` Q ${num(x)} ${num(y)} ${num((x + nx) / 2)} ${num((y + ny) / 2)}`;
  }
  const last = rest[rest.length - 1];
  if (last) d += ` L ${num(last[0])} ${num(last[1])}`;
  return d;
}

function strokePath(stroke: Stroke): string {
  const pts = smooth(stroke.points);
  const base = stroke.size / 2;

  if (pts.length === 1) {
    const { x, y, p } = pts[0];
    const r = num(base * (0.4 + 0.6 * p));
    return `M ${num(x - r)} ${num(y)} a ${r} ${r} 0 1 0 ${num(r * 2)} 0 a ${r} ${r} 0 1 0 ${num(-r * 2)} 0 Z`;
  }

  const len: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  const total = len[len.length - 1];
  const taper = Math.min(stroke.size * 3.5, total / 2);

  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];

  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;

    const fromStart = taper > 0 ? Math.min(1, len[i] / taper) : 1;
    const fromEnd = taper > 0 ? Math.min(1, (total - len[i]) / taper) : 1;
    const r = base * (0.32 + 0.68 * pts[i].p) * easeOut(Math.min(fromStart, fromEnd));

    left.push([pts[i].x - dy * r, pts[i].y + dx * r]);
    right.push([pts[i].x + dy * r, pts[i].y - dx * r]);
  }

  return `${side(left)} ${side(right.reverse(), true)} Z`;
}

function bounds(strokes: Stroke[], pad = 10) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of strokes) {
    const r = s.size / 2;
    for (const pt of s.points) {
      x0 = Math.min(x0, pt.x - r);
      y0 = Math.min(y0, pt.y - r);
      x1 = Math.max(x1, pt.x + r);
      y1 = Math.max(y1, pt.y + r);
    }
  }
  if (!isFinite(x0)) return null;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}

function strokesToSvg(strokes: Stroke[]): string | undefined {
  const b = bounds(strokes);
  if (!b) return undefined;
  const paths = strokes
    .map(
      (s) =>
        `<path d="${strokePath({ ...s, points: s.points.map((p) => ({ ...p, x: p.x - b.x, y: p.y - b.y })) })}" fill="${s.color}"/>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(b.w)}" height="${num(b.h)}" viewBox="0 0 ${num(b.w)} ${num(b.h)}">${paths}</svg>`;
}

function strokesToPng(strokes: Stroke[], scale = 2): string | undefined {
  const b = bounds(strokes);
  if (!b) return undefined;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(b.w * scale);
  canvas.height = Math.ceil(b.h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.scale(scale, scale);
  ctx.translate(-b.x, -b.y);
  for (const s of strokes) {
    ctx.fillStyle = s.color;
    ctx.fill(new Path2D(strokePath(s)));
  }
  return canvas.toDataURL("image/png");
}

function DrawBoard({
  strokes,
  setStrokes,
  color,
  onDark,
  disabled,
}: {
  strokes: Stroke[];
  setStrokes: React.Dispatch<React.SetStateAction<Stroke[]>>;
  color: string;
  onDark: boolean;
  disabled?: boolean;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const liveRef = React.useRef<Stroke | null>(null);
  const lastRef = React.useRef<{ x: number; y: number; t: number; p: number } | null>(null);
  const [drawing, setDrawing] = React.useState(false);

  const SIZE = 6;

  const paint = React.useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    const all = liveRef.current ? [...strokes, liveRef.current] : strokes;
    for (const s of all) {
      ctx.fillStyle = inkOnScreen(s.color, onDark);
      ctx.fill(new Path2D(strokePath(s)));
    }
  }, [strokes, onDark]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      paint();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [paint]);

  React.useEffect(paint, [paint]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>): Pt => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    let p: number;
    const now = performance.now();
    const last = lastRef.current;
    if (e.pointerType === "pen" && e.pressure > 0 && e.pressure !== 0.5) {
      p = e.pressure;
    } else if (last) {
      const dt = Math.max(1, now - last.t);
      const speed = Math.hypot(x - last.x, y - last.y) / dt;
      const target = Math.max(0.28, Math.min(1, 1 - speed / 2.4));
      p = last.p + (target - last.p) * 0.45;
    } else {
      p = 0.65;
    }
    lastRef.current = { x, y, t: now, p };
    return { x, y, p };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastRef.current = null;
    liveRef.current = { points: [point(e)], color, size: SIZE };
    setDrawing(true);
    paint();
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const live = liveRef.current;
    if (!live) return;
    const pt = point(e);
    const prev = live.points[live.points.length - 1];
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.1) return;
    live.points.push(pt);
    paint();
  };

  const end = () => {
    const live = liveRef.current;
    liveRef.current = null;
    lastRef.current = null;
    setDrawing(false);
    if (live && live.points.length) setStrokes((s) => [...s, live]);
  };

  const empty = strokes.length === 0 && !drawing;

  return (
    <div className="relative bg-[var(--bg)]">
      <canvas
        ref={canvasRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={end}
        onPointerCancel={end}
        role="img"
        aria-label="Signature drawing area"
        className={cn(
          "block h-[184px] w-full touch-none",
          disabled ? "cursor-default" : "cursor-crosshair",
        )}
      />
      <div className="pointer-events-none absolute inset-x-8 bottom-[46px] select-none">
        <div className="h-px w-full bg-[var(--border)]" />
        <AnimatePresence>
          {empty && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="m-0 mt-2 text-center text-[12.5px] text-[var(--text-muted)]"
            >
              Draw your signature above the line
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function useLevelledSizes(faces: Typeface[], capHeight: number) {
  const [sizes, setSizes] = React.useState<Record<string, number>>({});
  const facesKey = React.useMemo(
    () => faces.map((f) => `${f.name}:${f.family}`).join("|"),
    [faces],
  );

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    let cancelled = false;

    const measure = () => {
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx) return;
      const next: Record<string, number> = {};
      for (const face of faces) {
        ctx.font = `100px ${face.family}`;
        const x = ctx.measureText("x").actualBoundingBoxAscent || 45;
        next[face.name] = Math.round(Math.max(14, Math.min(26, (capHeight / x) * 100)));
      }
      if (!cancelled) {
        setSizes((prev) => {
          const keys = Object.keys(next);
          if (
            Object.keys(prev).length === keys.length &&
            keys.every((k) => prev[k] === next[k])
          ) {
            return prev;
          }
          return next;
        });
      }
    };

    measure();
    if ("fonts" in document) document.fonts.ready.then(() => !cancelled && measure());
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facesKey, capHeight]);

  return sizes;
}

function TypefacePicker({
  faces,
  value,
  onChange,
}: {
  faces: Typeface[];
  value: Typeface;
  onChange: (t: Typeface) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const sizes = useLevelledSizes(faces, 8);

  React.useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12.5px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--primary)]",
          open && "border-[var(--primary)]",
        )}
      >
        <span
          style={{
            fontFamily: value.family,
            fontSize: Math.round((sizes[value.name] ?? 20) * 0.78),
          }}
          className="leading-none"
        >
          {value.name}
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={SOFT} className="flex">
          <ChevronDown aria-hidden className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={SOFT}
            className="absolute left-0 top-[calc(100%+6px)] z-20 m-0 flex w-[212px] list-none flex-col gap-[2px] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl"
          >
            {faces.map((f) => {
              const active = f.name === value.name;
              return (
                <li key={f.name}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChange(f);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex h-[34px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-left transition-colors hover:bg-[var(--bg)]",
                      active && "bg-[var(--primary)]/15 text-[var(--primary)]",
                    )}
                  >
                    <span
                      style={{ fontFamily: f.family, fontSize: sizes[f.name] ?? 18 }}
                      className="truncate leading-none text-[var(--text)]"
                    >
                      {f.name}
                    </span>
                    {active && (
                      <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                    )}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function fitText(text: string, family: string, maxWidth: number, maxHeight: number, cap = 44) {
  const fallback = { size: cap, ascent: cap * 0.8, descent: cap * 0.2 };
  if (!text.trim() || typeof document === "undefined") return fallback;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return fallback;
  ctx.font = `100px ${family}`;
  const m = ctx.measureText(text);
  const w = m.width || 1;
  const ascent = m.actualBoundingBoxAscent || 80;
  const descent = m.actualBoundingBoxDescent || 20;
  const size = Math.max(
    16,
    Math.min(cap, (maxWidth / w) * 100, (maxHeight / (ascent + descent)) * 100),
  );
  return { size, ascent: (ascent * size) / 100, descent: (descent * size) / 100 };
}

function TypeBoard({
  value,
  onChange,
  face,
  color,
  onDark,
  reduceMotion,
}: {
  value: string;
  onChange: (v: string) => void;
  face: Typeface;
  color: string;
  onDark: boolean;
  reduceMotion: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const lineRef = React.useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = React.useState(() => ({ size: 44, ascent: 35, descent: 9 }));
  const [focused, setFocused] = React.useState(false);

  const BOX = 120;

  React.useEffect(() => {
    const el = lineRef.current;
    if (!el) return;
    const measure = () => {
      const next = fitText(value, face.family, el.clientWidth - 10, BOX - 12);
      setFit((prev) =>
        prev.size === next.size &&
        prev.ascent === next.ascent &&
        prev.descent === next.descent
          ? prev
          : next,
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    let cancelled = false;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => !cancelled && measure());
    }
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [value, face.family]);

  return (
    <div
      className="relative h-[184px] cursor-text bg-[var(--bg)] px-8"
      onClick={() => inputRef.current?.focus()}
    >
      <div className="absolute inset-x-8 bottom-[46px]">
        <div ref={lineRef} style={{ height: BOX }} className="flex items-end justify-center">
          <span
            style={{
              fontFamily: face.family,
              color: inkOnScreen(color, onDark),
              fontSize: fit.size,
              paddingBottom: Math.round(fit.descent),
            }}
            className="block whitespace-nowrap leading-none"
          >
            {value}
          </span>
          {focused && (
            <motion.span
              aria-hidden
              style={{ height: Math.max(18, fit.ascent), marginBottom: Math.round(fit.descent) }}
              animate={reduceMotion ? undefined : { opacity: [1, 1, 0, 0] }}
              transition={{ duration: 1.1, repeat: Infinity, times: [0, 0.5, 0.5, 1] }}
              className="ml-[3px] w-px shrink-0 bg-[var(--primary)]"
            />
          )}
        </div>
        <div className="h-px w-full bg-[var(--border)]" />
        {!value && (
          <p className="pointer-events-none m-0 mt-2 text-center text-[12.5px] text-[var(--text-muted)]">
            Type your full name
          </p>
        )}
      </div>

      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-label="Type your signature"
        maxLength={40}
        style={{ height: BOX }}
        className="absolute inset-x-8 bottom-[46px] w-auto bg-transparent text-center text-[15px] text-transparent caret-transparent outline-none"
      />
    </div>
  );
}

async function cleanUpload(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("could not read that image"));
      el.src = url;
    });

    const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(img, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        const alpha = Math.max(0, Math.min(255, (245 - lum) * 1.9));
        px[i + 3] = Math.min(px[i + 3], alpha);
        if (alpha > 24) {
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    ctx.putImageData(data, 0, 0);

    if (x1 < 0) return canvas.toDataURL("image/png");

    const pad = 6;
    x0 = Math.max(0, x0 - pad);
    y0 = Math.max(0, y0 - pad);
    x1 = Math.min(w - 1, x1 + pad);
    y1 = Math.min(h - 1, y1 + pad);

    const out = document.createElement("canvas");
    out.width = x1 - x0 + 1;
    out.height = y1 - y0 + 1;
    out
      .getContext("2d")!
      .drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function UploadBoard({
  image,
  setImage,
  error,
  setError,
}: {
  image: string | null;
  setImage: (v: string | null) => void;
  error: string | null;
  setError: (v: string | null) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [over, setOver] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const take = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("That file is not an image.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setImage(await cleanUpload(file));
    } catch {
      setError("That image could not be read.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-[184px] items-center justify-center bg-[var(--bg)] px-6">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
        className="sr-only"
      />
      {image ? (
        <div className="relative flex h-[148px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <img
            src={image}
            alt="Uploaded signature"
            className="max-h-full max-w-full object-contain"
          />
          <button
            type="button"
            onClick={() => setImage(null)}
            className="absolute right-2.5 top-2.5 flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-xs font-semibold text-[var(--text-soft)] hover:text-[var(--text)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            take(e.dataTransfer.files?.[0]);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          className={cn(
            "flex h-[148px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed text-center transition-colors",
            over
              ? "border-[var(--primary)] bg-[var(--primary)]/10"
              : "border-[var(--border)] bg-[var(--surface)]/60 hover:border-[var(--primary)]/60",
          )}
        >
          <ImageUp className="mb-2 h-5 w-5 text-[var(--primary)]" />
          <p className="m-0 text-[13px] font-semibold text-[var(--text)]">
            {busy ? "Cleaning image…" : "Drop an image, or browse"}
          </p>
          <p className="m-0 mt-1 text-[11.5px] text-[var(--text-muted)]">
            {error || "PNG or JPG. The paper behind it is removed for you."}
          </p>
        </div>
      )}
    </div>
  );
}

function typedToPng(text: string, family: string, color: string): string | undefined {
  if (!text.trim() || typeof document === "undefined") return undefined;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;

  const fontSize = 96;
  ctx.font = `${fontSize}px ${family}`;
  const metrics = ctx.measureText(text.trim());
  const pad = 28;
  const w = Math.max(120, Math.ceil((metrics.width || 120) + pad * 2));
  const h = Math.max(100, Math.ceil(fontSize * 1.45 + pad * 2));

  canvas.width = w * 2;
  canvas.height = h * 2;
  ctx.scale(2, 2);
  ctx.font = `${fontSize}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text.trim(), w / 2, h / 2);
  return canvas.toDataURL("image/png");
}

function typedToSvg(text: string, family: string, color: string): string | undefined {
  if (!text.trim()) return undefined;
  const escaped = text
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const width = Math.max(180, text.trim().length * 36);
  const height = 120;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-family="${escaped.replace(/"/g, "")}, ${family}" font-size="64" fill="${color}">${escaped}</text></svg>`;
}

export function SignaturePad({
  signerName = "",
  consent = DEFAULT_CONSENT,
  defaultMethod = "draw",
  typefaces = DEFAULT_TYPEFACES,
  inks = DEFAULT_INKS,
  saved = [],
  onSaveSignature,
  onDeleteSignature,
  loadFonts = true,
  onChange,
  onAccept,
  className,
  ...rest
}: SignaturePadProps) {
  useSigningFonts(loadFonts);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const onDark = useOnDark(rootRef);
  const reduceMotion = Boolean(useReducedMotion());

  const [method, setMethod] = React.useState<SignatureMethod>(defaultMethod);
  const [strokes, setStrokes] = React.useState<Stroke[]>([]);
  const [typed, setTyped] = React.useState<string>(signerName);
  const [face, setFace] = React.useState<Typeface>(typefaces[0] ?? DEFAULT_TYPEFACES[0]);
  const [ink, setInk] = React.useState<Ink>(inks[0] ?? DEFAULT_INKS[0]);
  const [uploaded, setUploaded] = React.useState<string | null>(null);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [localSaved, setLocalSaved] = React.useState<SavedSignature[]>(saved);
  const [selectedSavedId, setSelectedSavedId] = React.useState<string | null>(null);

  const onChangeRef = React.useRef(onChange);
  const onAcceptRef = React.useRef(onAccept);
  React.useEffect(() => {
    onChangeRef.current = onChange;
    onAcceptRef.current = onAccept;
  }, [onChange, onAccept]);

  const allSaved = React.useMemo(() => {
    const map = new Map<string, SavedSignature>();
    for (const item of saved) map.set(item.id, item);
    for (const item of localSaved) map.set(item.id, item);
    return Array.from(map.values());
  }, [saved, localSaved]);

  const currentResult = React.useMemo<SignatureResult | null>(() => {
    if (method === "draw") {
      if (strokes.length === 0) return null;
      const png = strokesToPng(strokes);
      if (!png) return null;
      return {
        method: "draw",
        png,
        svg: strokesToSvg(strokes),
        name: typed.trim() || signerName || undefined,
        color: ink.value,
        signedAt: new Date(),
      };
    }
    if (method === "type") {
      if (!typed.trim()) return null;
      const png = typedToPng(typed, face.family, ink.value);
      if (!png) return null;
      return {
        method: "type",
        png,
        svg: typedToSvg(typed, face.family, ink.value),
        name: typed.trim(),
        color: ink.value,
        signedAt: new Date(),
      };
    }
    if (method === "upload") {
      if (!uploaded) return null;
      return {
        method: "upload",
        png: uploaded,
        name: typed.trim() || signerName || undefined,
        color: ink.value,
        signedAt: new Date(),
      };
    }
    if (method === "saved") {
      const found = allSaved.find((s) => s.id === selectedSavedId);
      if (!found) return null;
      return {
        method: "saved",
        png: found.png,
        svg: found.svg,
        name: found.name || typed.trim() || signerName || undefined,
        color: ink.value,
        signedAt: new Date(),
      };
    }
    return null;
  }, [method, strokes, typed, signerName, ink.value, face.family, uploaded, allSaved, selectedSavedId]);

  const lastPngRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const nextPng = currentResult?.png ?? null;
    if (lastPngRef.current === nextPng) return;
    lastPngRef.current = nextPng;
    onChangeRef.current?.(currentResult);
    onAcceptRef.current?.(currentResult);
  }, [currentResult]);

  const handleKeepSignature = () => {
    if (!currentResult) return;
    const item: SavedSignature = {
      id: `sig-${Date.now()}`,
      png: currentResult.png,
      svg: currentResult.svg,
      label: currentResult.method === "type" ? face.name : `${currentResult.method} signature`,
      name: currentResult.name,
    };
    setLocalSaved((prev) => [item, ...prev]);
    setSelectedSavedId(item.id);
    onSaveSignature?.(item);
  };

  return (
    <div
      ref={rootRef}
      className={cn(
        "w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]",
        className,
      )}
      {...rest}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "draw", label: "Draw", icon: PenLine },
              { id: "type", label: "Type", icon: TypeIcon },
              { id: "upload", label: "Upload", icon: ImageUp },
              { id: "saved", label: "Saved", icon: BookmarkCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = method === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMethod(tab.id)}
                className={cn(
                  "flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors",
                  active
                    ? "bg-[var(--primary)] text-[var(--on-primary)]"
                    : "text-[var(--text-soft)] hover:bg-[var(--bg)] hover:text-[var(--text)]",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {method === "type" && (
            <TypefacePicker faces={typefaces} value={face} onChange={setFace} />
          )}
          <div className="flex items-center gap-1.5">
            {inks.map((item) => {
              const selected = item.value === ink.value;
              return (
                <button
                  key={item.name}
                  type="button"
                  title={item.name}
                  aria-label={`Ink color ${item.name}`}
                  onClick={() => setInk(item)}
                  style={{ backgroundColor: inkOnScreen(item.value, onDark) }}
                  className={cn(
                    "h-5 w-5 cursor-pointer rounded-full border border-[var(--border)] transition-transform",
                    selected &&
                      "scale-110 ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--surface)]",
                  )}
                />
              );
            })}
          </div>
        </div>
      </div>

      <div>
        {method === "draw" && (
          <DrawBoard
            strokes={strokes}
            setStrokes={setStrokes}
            color={ink.value}
            onDark={onDark}
          />
        )}
        {method === "type" && (
          <TypeBoard
            value={typed}
            onChange={setTyped}
            face={face}
            color={ink.value}
            onDark={onDark}
            reduceMotion={reduceMotion}
          />
        )}
        {method === "upload" && (
          <UploadBoard
            image={uploaded}
            setImage={setUploaded}
            error={uploadError}
            setError={setUploadError}
          />
        )}
        {method === "saved" && (
          <div className="grid h-[184px] grid-cols-2 gap-2.5 overflow-y-auto bg-[var(--bg)] p-4 sm:grid-cols-3">
            {allSaved.length === 0 ? (
              <div className="col-span-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                No saved signatures yet. Draw or type one and click &ldquo;Save signature&rdquo;.
              </div>
            ) : (
              allSaved.map((item) => {
                const active = selectedSavedId === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedSavedId(item.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setSelectedSavedId(item.id);
                    }}
                    className={cn(
                      "group relative flex cursor-pointer flex-col items-center justify-center rounded-xl border p-2.5 transition-colors",
                      active
                        ? "border-[var(--primary)] bg-[var(--primary)]/12"
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/50",
                    )}
                  >
                    <img
                      src={item.png}
                      alt={item.label || "Saved signature"}
                      className="h-14 max-w-full object-contain"
                    />
                    <span className="mt-1 truncate text-[11px] text-[var(--text-muted)]">
                      {item.label || item.name || "Signature"}
                    </span>
                    {onDeleteSignature && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocalSaved((prev) => prev.filter((s) => s.id !== item.id));
                          if (selectedSavedId === item.id) setSelectedSavedId(null);
                          onDeleteSignature(item.id);
                        }}
                        aria-label="Delete saved signature"
                        className="absolute right-1.5 top-1.5 cursor-pointer rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--danger)] group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-2.5">
        <p className="m-0 max-w-2xl text-[11.5px] leading-relaxed text-[var(--text-muted)]">
          {consent}
        </p>

        <div className="flex items-center gap-1.5">
          {method === "draw" && (
            <>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes((s) => s.slice(0, -1))}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-semibold text-[var(--text-soft)] hover:text-[var(--text)] disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={() => setStrokes([])}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-semibold text-[var(--text-soft)] hover:text-[var(--text)] disabled:opacity-40"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear
              </button>
            </>
          )}
          <button
            type="button"
            disabled={!currentResult}
            onClick={handleKeepSignature}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-semibold text-[var(--text-soft)] hover:text-[var(--text)] disabled:opacity-40"
          >
            <BookmarkCheck className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
