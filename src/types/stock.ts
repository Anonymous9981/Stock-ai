export type SignalBias = 'Bullish' | 'Neutral' | 'Bearish';
export type ChartRange = '1D' | '5D' | '1M' | '3M' | '6M' | '1Y' | '5Y';
export type ActiveView = 'overview' | 'portfolio' | 'predictive' | 'watchlists';
export type SortField = 'symbol' | 'price' | 'changePercent' | 'marketValue' | 'totalPnl' | 'totalPnlPct';
export type SortDir = 'asc' | 'desc';

export interface Watchlist {
  id: string;
  name: string;
  symbols: string[];
  createdAt: string;
}

export interface Holding {
  symbol: string;
  quantity: number;
  avgCost: number;
  buyDate?: string;
  notes?: string;
}

export interface MarketQuote {
  symbol: string;
  shortName: string;
  longName?: string;
  exchange: string;
  currency: string;
  marketState: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  sparkline: number[];
  source: 'yahoo' | 'stooq';
  fetchedAt: number;
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  score: number;
}

export interface ChartPoint {
  time: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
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

export interface ChartResponse {
  symbol: string;
  shortName: string;
  exchange: string;
  currency: string;
  marketState: string;
  regularMarketPrice: number;
  previousClose: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  range: string;
  interval: string;
  source: 'yahoo' | 'stooq';
  fetchedAt: number;
  points: ChartPoint[];
  summary: TechnicalSummary;
}

export interface AIOutlook {
  symbol: string;
  companyName: string;
  currency: string;
  currentPrice: number;
  rangeLabel: string;
  horizon: '1-3 Months' | '6-12 Months';
  generatedAt: string;
  stance: SignalBias;
  conviction: 'High' | 'Medium' | 'Low';
  summary: string;
  targets: {
    bear: number;
    base: number;
    bull: number;
  };
  keyDrivers: string[];
  riskFactors: string[];
  technicalAlignment: string;
  watchLevels: {
    support: number;
    resistance: number;
  };
  disclaimer: string;
}

export interface PersistedState {
  version: number;
  watchlists: Watchlist[];
  activeWatchlistId: string;
  holdings: Record<string, Holding>;
  selectedSymbol: string;
  theme: 'light' | 'dark';
  cachedQuotes: Record<string, MarketQuote>;
}
