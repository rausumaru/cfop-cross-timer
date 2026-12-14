export type SolvePenalty = 'OK' | '+2' | 'DNF';

export function formatTime(ms: number | null | undefined): string {
  if (ms === Infinity || ms == null || Number.isNaN(ms)) return 'DNF';
  const sec = ms / 1000;
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const rem = (sec % 60).toFixed(2).padStart(5, '0');
    return `${m}:${rem}`;
  }
  return sec.toFixed(2);
}

/**
 * Standard WCA trimmed mean:
 * - len < 3 -> null
 * - trim = len >= 20 ? Math.ceil(len * 0.05) : 1
 * - DNF count > trim -> Infinity
 */
export function calcWcaAverage(values: ReadonlyArray<number | null>): number | null {
  if (values.length < 3) return null;
  if (values.some((v) => v === null)) return null;
  const nums = values as number[];
  const trim = nums.length >= 20 ? Math.ceil(nums.length * 0.05) : 1;
  const dnfCount = nums.filter((v) => v === Infinity).length;
  if (dnfCount > trim) return Infinity;
  const sorted = [...nums].sort((a, b) => a - b);
  const trimmed = sorted.slice(trim, sorted.length - trim);
  const sum = trimmed.reduce((acc, v) => acc + v, 0);
  return sum / trimmed.length;
}

export function calcCurrentAndBestAo(
  values: ReadonlyArray<number | null>,
  windowSize: number
): { current: number | null; best: number | null } {
  if (values.length < windowSize) {
    return { current: null, best: null };
  }

  let current: number | null = null;
  let bestFinite = Infinity;
  let hasAnyWindow = false;

  for (let i = windowSize - 1; i < values.length; i++) {
    const ao = calcWcaAverage(values.slice(i - windowSize + 1, i + 1));
    if (ao !== null) {
      hasAnyWindow = true;
      current = ao;
      if (ao !== Infinity && ao < bestFinite) {
        bestFinite = ao;
      }
    }
  }

  if (!hasAnyWindow) {
    return { current: null, best: null };
  }

  return {
    current,
    best: bestFinite === Infinity ? Infinity : bestFinite,
  };
}

export function calcProvisionalMean(values: ReadonlyArray<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null && v !== Infinity);
  if (valid.length === 0) return null;
  return valid.reduce((acc, v) => acc + v, 0) / valid.length;
}

export function calcHarmonicMean(values: ReadonlyArray<number | null>): number | null {
  if (values.length === 0) return null;
  let invSum = 0;
  for (const v of values) {
    if (v === null) return null;
    if (v !== Infinity) {
      invSum += 1 / Math.max(10, v);
    }
  }
  if (invSum === 0) return Infinity;
  return values.length / invSum;
}

export function quantileSorted(sortedArr: ReadonlyArray<number>, q: number): number {
  const pos = (sortedArr.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sortedArr[lo];
  return sortedArr[lo] + (sortedArr[hi] - sortedArr[lo]) * (pos - lo);
}

export function calcSuccessSummary(penalties: ReadonlyArray<SolvePenalty>): {
  total: number;
  ok: number;
  dnf: number;
  rate: number | null;
} {
  const total = penalties.length;
  const dnf = penalties.filter((p) => p === 'DNF').length;
  const ok = total - dnf;
  const rate = total > 0 ? (ok / total) * 100 : null;
  return { total, ok, dnf, rate };
}
