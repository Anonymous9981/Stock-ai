import { GoogleGenAI } from '@google/genai';
import type { TechnicalSummary } from './technicals.ts';

export interface AIOutlookPayload {
  symbol: string;
  companyName: string;
  currency: string;
  currentPrice: number;
  rangeLabel: string;
  horizon: '1-3 Months' | '6-12 Months';
  generatedAt: string;
  stance: 'Bullish' | 'Neutral' | 'Bearish';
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

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateStockOutlook(params: {
  symbol: string;
  companyName: string;
  exchange: string;
  currency: string;
  currentPrice: number;
  changePercent: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  rangeLabel: string;
  horizon: '1-3 Months' | '6-12 Months';
  summary: TechnicalSummary;
}): Promise<AIOutlookPayload> {
  const ai = getAiClient();

  const prompt = [
    `Provide a grounded quantitative & fundamental predictive price outlook for ${params.companyName} (${params.symbol}) traded on ${params.exchange}.`,
    `Horizon: ${params.horizon}.`,
    `Currency: ${params.currency}.`,
    `Latest Price: ${params.currentPrice} (${params.changePercent >= 0 ? '+' : ''}${params.changePercent.toFixed(2)}% recent session).`,
    `52-Week Range: ${params.fiftyTwoWeekLow} to ${params.fiftyTwoWeekHigh} (Position: ${params.summary.fiftyTwoWeekPosition ?? 'N/A'}%).`,
    `Computed Technicals (${params.rangeLabel} series):`,
    `- Overall quantitative bias: ${params.summary.overallBias} (${params.summary.bullishCount} bullish / ${params.summary.neutralCount} neutral / ${params.summary.bearishCount} bearish signals)`,
    `- SMA 20: ${params.summary.sma20 ?? 'N/A'}, SMA 50: ${params.summary.sma50 ?? 'N/A'}`,
    `- RSI (14): ${params.summary.rsi14 ?? 'N/A'}`,
    `- MACD: ${params.summary.macd ?? 'N/A'} (Signal: ${params.summary.macdSignal ?? 'N/A'}, Hist: ${params.summary.macdHist ?? 'N/A'})`,
    `- ATR (14): ${params.summary.atr14 ?? 'N/A'}, Annualized Volatility: ${params.summary.volatilityPct ?? 'N/A'}%`,
    `- Linear trend slope: ${params.summary.trendSlopePctPerBar}%/bar (R² = ${params.summary.trendRSquared})`,
    `- Pivot Support 1: ${params.summary.support1}, Resistance 1: ${params.summary.resistance1}`,
    `Ensure bear < base < bull targets are realistic relative to ${params.currentPrice} and the ${params.horizon} horizon and volatility.`,
    `Be objective, concise, and clear — avoid hype.`,
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'You are an institutional equity research analyst. Synthesize real market price data and computed technical indicators into a sober, structured scenario outlook. Always keep numeric price targets strictly in the stated currency and realistic relative to current price and volatility. Keep summary to 2-3 clear sentences and each bullet under 18 words.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          stance: { type: 'string', enum: ['Bullish', 'Neutral', 'Bearish'] },
          conviction: { type: 'string', enum: ['High', 'Medium', 'Low'] },
          summary: { type: 'string' },
          targets: {
            type: 'object',
            properties: {
              bear: { type: 'number' },
              base: { type: 'number' },
              bull: { type: 'number' },
            },
            required: ['bear', 'base', 'bull'],
          },
          keyDrivers: { type: 'array', items: { type: 'string' } },
          riskFactors: { type: 'array', items: { type: 'string' } },
          technicalAlignment: { type: 'string' },
          watchLevels: {
            type: 'object',
            properties: {
              support: { type: 'number' },
              resistance: { type: 'number' },
            },
            required: ['support', 'resistance'],
          },
        },
        required: [
          'stance',
          'conviction',
          'summary',
          'targets',
          'keyDrivers',
          'riskFactors',
          'technicalAlignment',
          'watchLevels',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI model returned an empty analysis response.');
  }

  const parsed = JSON.parse(rawText);
  return {
    symbol: params.symbol,
    companyName: params.companyName,
    currency: params.currency,
    currentPrice: params.currentPrice,
    rangeLabel: params.rangeLabel,
    horizon: params.horizon,
    generatedAt: new Date().toISOString(),
    stance: parsed.stance,
    conviction: parsed.conviction,
    summary: String(parsed.summary ?? ''),
    targets: {
      bear: Number(parsed.targets?.bear ?? params.currentPrice * 0.85),
      base: Number(parsed.targets?.base ?? params.currentPrice * 1.05),
      bull: Number(parsed.targets?.bull ?? params.currentPrice * 1.2),
    },
    keyDrivers: Array.isArray(parsed.keyDrivers) ? parsed.keyDrivers.slice(0, 4).map(String) : [],
    riskFactors: Array.isArray(parsed.riskFactors) ? parsed.riskFactors.slice(0, 4).map(String) : [],
    technicalAlignment: String(parsed.technicalAlignment ?? ''),
    watchLevels: {
      support: Number(parsed.watchLevels?.support ?? params.summary.support1),
      resistance: Number(parsed.watchLevels?.resistance ?? params.summary.resistance1),
    },
    disclaimer: 'AI-generated scenario analysis based on public market data and technical indicators. Not financial advice.',
  };
}
