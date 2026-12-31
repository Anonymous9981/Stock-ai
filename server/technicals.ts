import type { OhlcvPoint } from './market.ts';

export type SignalBias = 'Bullish' | 'Neutral' | 'Bearish';

export interface ChartPointWithIndicators extends OhlcvPoint {
  sma20: number | null;
  sma50: number | null;
  bbUpper: number | null;
  bbLower: number | null;
  bbMid: number | null;
  rsi14: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHist: number | null;
}

export interface IndicatorSignalItem {
  name: string;
  valueLabel: string;
  bias: SignalBias;
  detail: string;
}

export interface ProjectionPoint {
  label: string;
  mid: number;
  upper: number;
  lower: number;
}

export interface TechnicalSummary {
  overallBias: SignalBias;
  bullishCount: number;
  neutralCount: number;
  bearishCount: number;
  latestPrice: number;
  sma20: number | null;
  sma50: number | null;
  ema12: number | null;
  ema26: number | null;
  rsi14: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHist: number | null;
  atr14: number | null;
  volatilityPct: number | null;
  pivot: number;
  support1: number;
  support2: number;
  resistance1: number;
  resistance2: number;
  fiftyTwoWeekPosition: number | null;
  trendSlopePctPerBar: number;
  trendRSquared: number;
  signals: IndicatorSignalItem[];
  projection: ProjectionPoint[];
}

function round(n: number | null, digits = 2): number | null {
  if (n === null || !Number.isFinite(n)) return null;
  const f = Math.pow(10, digits);
  return Math.round(n * f) / f;
}

function computeSma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function computeEma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function computeBollinger(values: number[], period = 20, mult = 2): {
  mid: Array<number | null>;
  upper: Array<number | null>;
  lower: Array<number | null>;
} {
  const mid = computeSma(values, period);
  const upper: Array<number | null> = new Array(values.length).fill(null);
  const lower: Array<number | null> = new Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    const m = mid[i];
    if (m === null) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = values[j] - m;
      sq += d * d;
    }
    const std = Math.sqrt(sq / period);
    upper[i] = m + mult * std;
    lower[i] = m - mult * std;
  }
  return { mid, upper, lower };
}

function computeRsi(values: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff > 0) gainSum += diff;
    else lossSum -= diff;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function computeMacd(values: number[]): {
  macd: Array<number | null>;
  signal: Array<number | null>;
  hist: Array<number | null>;
} {
  const ema12 = computeEma(values, 12);
  const ema26 = computeEma(values, 26);
  const macd: Array<number | null> = new Array(values.length).fill(null);
  const validMacd: number[] = [];
  const validIndices: number[] = [];

  for (let i = 0; i < values.length; i++) {
    if (ema12[i] !== null && ema26[i] !== null) {
      const m = ema12[i]! - ema26[i]!;
      macd[i] = m;
      validMacd.push(m);
      validIndices.push(i);
    }
  }

  const sigRaw = computeEma(validMacd, 9);
  const signal: Array<number | null> = new Array(values.length).fill(null);
  const hist: Array<number | null> = new Array(values.length).fill(null);

  sigRaw.forEach((s, idx) => {
    const origIdx = validIndices[idx];
    if (s !== null && macd[origIdx] !== null) {
      signal[origIdx] = s;
      hist[origIdx] = macd[origIdx]! - s;
    }
  });

  return { macd, signal, hist };
}

function computeAtr(points: OhlcvPoint[], period = 14): number | null {
  if (points.length <= period) return null;
  const trs: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const prevClose = points[i - 1].close;
    const tr = Math.max(
      points[i].high - points[i].low,
      Math.abs(points[i].high - prevClose),
      Math.abs(points[i].low - prevClose)
    );
    trs.push(tr);
  }
  const recent = trs.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

function linearRegression(closes: number[]): { slope: number; intercept: number; rSquared: number; residualStd: number } {
  const n = closes.length;
  if (n < 3) {
    return { slope: 0, intercept: closes[closes.length - 1] ?? 0, rSquared: 0, residualStd: 0 };
  }
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += closes[i];
    sumXY += i * closes[i];
    sumX2 += i * i;
  }
  const denom = n * sumX2 - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = slope * i + intercept;
    ssRes += Math.pow(closes[i] - pred, 2);
    ssTot += Math.pow(closes[i] - meanY, 2);
  }
  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const residualStd = Math.sqrt(ssRes / Math.max(1, n - 2));
  return { slope, intercept, rSquared, residualStd };
}

export function computeTechnicals(
  points: OhlcvPoint[],
  fiftyTwoWeekHigh?: number,
  fiftyTwoWeekLow?: number
): { enriched: ChartPointWithIndicators[]; summary: TechnicalSummary } {
  const closes = points.map((p) => p.close);
  const sma20Arr = computeSma(closes, 20);
  const sma50Arr = computeSma(closes, 50);
  const ema12Arr = computeEma(closes, 12);
  const ema26Arr = computeEma(closes, 26);
  const bb = computeBollinger(closes, 20, 2);
  const rsiArr = computeRsi(closes, 14);
  const macdRes = computeMacd(closes);

  const enriched: ChartPointWithIndicators[] = points.map((p, i) => ({
    ...p,
    sma20: round(sma20Arr[i], 3),
    sma50: round(sma50Arr[i], 3),
    bbUpper: round(bb.upper[i], 3),
    bbLower: round(bb.lower[i], 3),
    bbMid: round(bb.mid[i], 3),
    rsi14: round(rsiArr[i], 2),
    macd: round(macdRes.macd[i], 3),
    macdSignal: round(macdRes.signal[i], 3),
    macdHist: round(macdRes.hist[i], 3),
  }));

  const lastIdx = points.length - 1;
  const latestPrice = closes[lastIdx] ?? 0;
  const sma20 = sma20Arr[lastIdx] ?? null;
  const sma50 = sma50Arr[lastIdx] ?? null;
  const ema12 = ema12Arr[lastIdx] ?? null;
  const ema26 = ema26Arr[lastIdx] ?? null;
  const rsi14 = rsiArr[lastIdx] ?? null;
  const macd = macdRes.macd[lastIdx] ?? null;
  const macdSignal = macdRes.signal[lastIdx] ?? null;
  const macdHist = macdRes.hist[lastIdx] ?? null;
  const atr14 = computeAtr(points, 14);

  // Annualized volatility proxy from log returns
  let volatilityPct: number | null = null;
  if (closes.length >= 10) {
    const returns: number[] = [];
    for (let i = Math.max(1, closes.length - 30); i < closes.length; i++) {
      if (closes[i - 1] > 0) returns.push(Math.log(closes[i] / closes[i - 1]));
    }
    if (returns.length >= 5) {
      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (returns.length - 1);
      volatilityPct = Math.sqrt(variance) * Math.sqrt(252) * 100;
    }
  }

  // Pivot support & resistance from recent 20-bar window
  const windowPts = points.slice(-20);
  const wHigh = Math.max(...windowPts.map((p) => p.high));
  const wLow = Math.min(...windowPts.map((p) => p.low));
  const pivot = (wHigh + wLow + latestPrice) / 3;
  const resistance1 = 2 * pivot - wLow;
  const support1 = 2 * pivot - wHigh;
  const resistance2 = pivot + (wHigh - wLow);
  const support2 = pivot - (wHigh - wLow);

  const fiftyTwoWeekPosition =
    typeof fiftyTwoWeekHigh === 'number' &&
    typeof fiftyTwoWeekLow === 'number' &&
    fiftyTwoWeekHigh > fiftyTwoWeekLow
      ? Math.max(0, Math.min(100, ((latestPrice - fiftyTwoWeekLow) / (fiftyTwoWeekHigh - fiftyTwoWeekLow)) * 100))
      : null;

  // Linear regression on trailing 40 bars
  const regWindow = closes.slice(-40);
  const reg = linearRegression(regWindow);
  const slopePctPerBar = latestPrice > 0 ? (reg.slope / latestPrice) * 100 : 0;

  // 10-step statistical projection cone
  const projection: ProjectionPoint[] = [];
  const baseSteps = 10;
  const lastX = regWindow.length - 1;
  const anchorPred = reg.slope * lastX + reg.intercept;
  const offset = latestPrice - anchorPred;
  const baseBand = Math.max(reg.residualStd, atr14 ?? latestPrice * 0.015);

  for (let s = 1; s <= baseSteps; s++) {
    const rawMid = reg.slope * (lastX + s) + reg.intercept + offset;
    const mid = Math.max(0.01, rawMid);
    const spread = baseBand * Math.sqrt(s) * 0.85;
    projection.push({
      label: `+${s}`,
      mid: Number(mid.toFixed(2)),
      upper: Number((mid + spread).toFixed(2)),
      lower: Number(Math.max(0.01, mid - spread).toFixed(2)),
    });
  }

  // Deterministic signal matrix
  const signals: IndicatorSignalItem[] = [];

  if (rsi14 !== null) {
    let bias: SignalBias = 'Neutral';
    let detail = 'Momentum is balanced between buyers and sellers';
    if (rsi14 <= 32) {
      bias = 'Bullish';
      detail = 'Oversold zone — elevated rebound probability';
    } else if (rsi14 >= 68) {
      bias = 'Bearish';
      detail = 'Overbought zone — watch for pullback risk';
    } else if (rsi14 > 54) {
      bias = 'Bullish';
      detail = 'Constructive upward momentum above midline';
    } else if (rsi14 < 46) {
      bias = 'Bearish';
      detail = 'Soft momentum below midline';
    }
    signals.push({ name: 'RSI (14)', valueLabel: rsi14.toFixed(1), bias, detail });
  }

  if (macd !== null && macdSignal !== null && macdHist !== null) {
    const bias: SignalBias = macdHist > 0 ? 'Bullish' : macdHist < 0 ? 'Bearish' : 'Neutral';
    const detail =
      macdHist > 0
        ? 'MACD line above signal line — positive crossover pressure'
        : macdHist < 0
          ? 'MACD line below signal line — downward momentum'
          : 'MACD flat on signal line';
    signals.push({
      name: 'MACD (12/26/9)',
      valueLabel: `${macd >= 0 ? '+' : ''}${macd.toFixed(2)}`,
      bias,
      detail,
    });
  }

  if (sma20 !== null) {
    const pct = ((latestPrice - sma20) / sma20) * 100;
    const bias: SignalBias = pct > 1 ? 'Bullish' : pct < -1 ? 'Bearish' : 'Neutral';
    signals.push({
      name: 'Price vs SMA 20',
      valueLabel: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`,
      bias,
      detail: pct >= 0 ? 'Trading above short-term moving average' : 'Trading below short-term moving average',
    });
  }

  if (sma20 !== null && sma50 !== null) {
    const bias: SignalBias = sma20 > sma50 * 1.005 ? 'Bullish' : sma20 < sma50 * 0.995 ? 'Bearish' : 'Neutral';
    signals.push({
      name: 'SMA 20 / 50 Cross',
      valueLabel: `${sma20.toFixed(2)} / ${sma50.toFixed(2)}`,
      bias,
      detail: bias === 'Bullish' ? 'Short trend leads medium trend higher' : bias === 'Bearish' ? 'Short trend lags medium trend' : 'Moving averages converging',
    });
  }

  const bbUpperLast = bb.upper[lastIdx];
  const bbLowerLast = bb.lower[lastIdx];
  if (bbUpperLast !== null && bbLowerLast !== null && bbUpperLast > bbLowerLast) {
    const pos = ((latestPrice - bbLowerLast) / (bbUpperLast - bbLowerLast)) * 100;
    const bias: SignalBias = pos < 20 ? 'Bullish' : pos > 85 ? 'Bearish' : 'Neutral';
    signals.push({
      name: 'Bollinger Position',
      valueLabel: `${pos.toFixed(0)}%`,
      bias,
      detail:
        pos < 20
          ? 'Near lower volatility band (mean-reversion support)'
          : pos > 85
            ? 'Near upper volatility band (extended)'
            : 'Mid-channel inside normal volatility range',
    });
  }

  const slopeBias: SignalBias = slopePctPerBar > 0.08 ? 'Bullish' : slopePctPerBar < -0.08 ? 'Bearish' : 'Neutral';
  signals.push({
    name: 'Linear Trend Slope',
    valueLabel: `${slopePctPerBar >= 0 ? '+' : ''}${slopePctPerBar.toFixed(2)}%/bar`,
    bias: slopeBias,
    detail: `Trend fit R² = ${reg.rSquared.toFixed(2)} over trailing ${regWindow.length} bars`,
  });

  const bullishCount = signals.filter((s) => s.bias === 'Bullish').length;
  const bearishCount = signals.filter((s) => s.bias === 'Bearish').length;
  const neutralCount = signals.filter((s) => s.bias === 'Neutral').length;

  let overallBias: SignalBias = 'Neutral';
  if (bullishCount >= bearishCount + 2) overallBias = 'Bullish';
  else if (bearishCount >= bullishCount + 2) overallBias = 'Bearish';
  else if (bullishCount > bearishCount && latestPrice >= (sma20 ?? latestPrice)) overallBias = 'Bullish';
  else if (bearishCount > bullishCount && latestPrice < (sma20 ?? latestPrice)) overallBias = 'Bearish';

  return {
    enriched,
    summary: {
      overallBias,
      bullishCount,
      neutralCount,
      bearishCount,
      latestPrice: Number(latestPrice.toFixed(4)),
      sma20: round(sma20, 2),
      sma50: round(sma50, 2),
      ema12: round(ema12, 2),
      ema26: round(ema26, 2),
      rsi14: round(rsi14, 1),
      macd: round(macd, 3),
      macdSignal: round(macdSignal, 3),
      macdHist: round(macdHist, 3),
      atr14: round(atr14, 2),
      volatilityPct: round(volatilityPct, 1),
      pivot: Number(pivot.toFixed(2)),
      support1: Number(support1.toFixed(2)),
      support2: Number(support2.toFixed(2)),
      resistance1: Number(resistance1.toFixed(2)),
      resistance2: Number(resistance2.toFixed(2)),
      fiftyTwoWeekPosition: round(fiftyTwoWeekPosition, 1),
      trendSlopePctPerBar: Number(slopePctPerBar.toFixed(3)),
      trendRSquared: Number(reg.rSquared.toFixed(2)),
      signals,
      projection,
    },
  };
}
