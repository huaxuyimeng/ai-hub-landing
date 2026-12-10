/**
 * 颜色 → OKLCH 转换（零依赖，sRGB / HSL → OKLab → LCh hue）
 *
 * 为什么必须 OKLCH：蓝紫渐变判定是 hue ∈ [240°, 290°] 的色相问题，
 * RGB 空间里 #6366f1 这类颜色肉眼/正则都认不出来，色相只在感知均匀空间里才成立。
 * 参考规格：docs/施工方案/代码审查工作台 §AI 味检测（T1 视觉层）。
 */

export interface Oklch {
  /** 亮度 0~1 */
  l: number;
  /** 彩度（chroma） */
  c: number;
  /** 色相 0~360° */
  h: number;
}

function srgbLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function cbrt(x: number): number {
  return Math.cbrt(Math.max(0, x));
}

/** 线性 RGB → OKLab（Björn Ottosson 标准矩阵） */
function linearRgbToOkLab(r: number, g: number, b: number): { L: number; a: number; b: number } {
  const lr = srgbLinear(r);
  const lg = srgbLinear(g);
  const lb = srgbLinear(b);
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
  const l_ = cbrt(l);
  const m_ = cbrt(m);
  const s_ = cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

function okLabToOklch(L: number, a: number, b: number): Oklch {
  const c = Math.sqrt(a * a + b * b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h };
}

/** 便捷重载：接受 OKLab 对象 */
function okLabToOklchFromObj(lab: { L: number; a: number; b: number }): Oklch {
  return okLabToOklch(lab.L, lab.a, lab.b);
}

/** #rgb / #rrggbb → OKLCH；非法输入返回 null */
export function hexToOklch(hex: string): Oklch | null {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1];
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return okLabToOklchFromObj(linearRgbToOkLab(r, g, b));
}

/** hsl(h, s%, l%) → OKLCH（先转 RGB）；非法返回 null */
export function hslToOklch(hDeg: number, sPct: number, lPct: number): Oklch | null {
  const h = ((hDeg % 360) + 360) % 360 / 360;
  const s = sPct / 100;
  const l = lPct / 100;
  if (![h, s, l].every((v) => Number.isFinite(v))) return null;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t0: number): number => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const r = channel(h + 1 / 3);
  const g = channel(h);
  const b = channel(h - 1 / 3);
  return okLabToOklchFromObj(linearRgbToOkLab(r, g, b));
}

/** rgba?(r,g,b[,...]) → OKLCH；非法返回 null */
export function rgbToOklch(r: number, g: number, b: number): Oklch | null {
  if ([r, g, b].some((v) => !Number.isFinite(v))) return null;
  return okLabToOklchFromObj(linearRgbToOkLab(r / 255, g / 255, b / 255));
}

const HEX_RE = /#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/gi;
const RGB_RE = /\brgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi;
const HSL_RE = /\bhsla?\(\s*(-?\d{1,3})(?:deg)?\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%/gi;

/** 蓝紫区间（规格 T1：hue ∈ [240°, 290°]） */
export const BLUE_PURPLE_RANGE: [number, number] = [240, 290];

/** 从一段文本（如 gradient 表达式）提取全部色标并转 OKLCH */
export function extractOklchStops(text: string): Oklch[] {
  const stops: Oklch[] = [];
  for (const m of text.matchAll(HEX_RE)) {
    const v = hexToOklch(m[0]);
    if (v) stops.push(v);
  }
  for (const m of text.matchAll(RGB_RE)) {
    const v = rgbToOklch(Number(m[1]), Number(m[2]), Number(m[3]));
    if (v) stops.push(v);
  }
  for (const m of text.matchAll(HSL_RE)) {
    const v = hslToOklch(Number(m[1]), Number(m[2]), Number(m[3]));
    if (v) stops.push(v);
  }
  return stops;
}

/** 是否命中蓝紫：任一色标 hue ∈ [240,290] 且有彩度 */
export function hasBluePurple(stops: Oklch[]): boolean {
  return stops.some((s) => s.c >= 0.03 && s.h >= BLUE_PURPLE_RANGE[0] && s.h <= BLUE_PURPLE_RANGE[1]);
}
