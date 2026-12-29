export const CBSL_PORTAL_URL =
  'https://www.cbsl.gov.lk/en/statistics/economic-indicators/price-report';

export const CBSL_ALLOWED_HOSTS = new Set(['www.cbsl.gov.lk', 'cbsl.gov.lk']);

export interface CbslParsedPriceItem {
  productId: string;
  matchedLabel: string;
  wholesalePrice: number;
  retailPrice?: number;
  marketHint: 'pettah' | 'dambulla' | 'narahenpita' | 'report';
}

export interface ParsedCbslReport {
  reportDate: string;
  reportUrl: string;
  items: CbslParsedPriceItem[];
}

export interface CbslSyncResponse {
  status: 'live' | 'unavailable';
  sourceUrl: string;
  reportUrl?: string;
  reportDate?: string;
  fetchedAt: string;
  cached?: boolean;
  message: string;
  items: CbslParsedPriceItem[];
}

export interface ProductMatcher {
  productId: string;
  patterns: RegExp[];
}

/**
 * Aliases matching Central Bank of Sri Lanka (CBSL) Daily Price Report rows
 * for LankaGovi's 22 catalog vegetables and fruits.
 */
export const CBSL_PRODUCT_MATCHERS: ProductMatcher[] = [
  { productId: 'prod-beans', patterns: [/\b(?:green\s+)?beans\b/i, /\bbonchi\b/i] },
  { productId: 'prod-carrot', patterns: [/\bcarrot[s]?\b/i] },
  { productId: 'prod-leeks', patterns: [/\bleeks?\b/i] },
  { productId: 'prod-cabbage', patterns: [/\bcabbage\b/i] },
  { productId: 'prod-beetroot', patterns: [/\bbeet\s*root\b/i] },
  { productId: 'prod-tomato', patterns: [/\btomato(?:es)?\b/i] },
  { productId: 'prod-brinjal', patterns: [/\bbrinjal[s]?\b/i, /\beggplant\b/i] },
  { productId: 'prod-pumpkin', patterns: [/\bpumpkin\b/i] },
  { productId: 'prod-snake-gourd', patterns: [/\bsnake\s+gourd\b/i] },
  { productId: 'prod-bitter-gourd', patterns: [/\bbitter\s+gourd\b/i] },
  { productId: 'prod-capsicum', patterns: [/\bcapsicum\b/i, /\bmalu\s*miris\b/i] },
  { productId: 'prod-green-chilli', patterns: [/\bgreen\s+chill(?:i|ie|y|ies)\b/i] },
  { productId: 'prod-lime', patterns: [/\b(?:green\s+)?lime[s]?\b/i] },
  {
    productId: 'prod-red-onion',
    patterns: [/\bred\s+onion\s*\(\s*local\s*\)/i, /\bred\s+onion[s]?\b/i],
  },
  {
    productId: 'prod-big-onion',
    patterns: [/\bbig\s+onion\s*\(\s*local\s*\)/i, /\bbig\s+onion[s]?\b/i],
  },
  {
    productId: 'prod-potato',
    patterns: [
      /\bpotato(?:es)?\s*\(\s*nuwara\s*eliya\s*\)/i,
      /\bpotato(?:es)?\s*\(\s*local\s*\)/i,
      /\bpotato(?:es)?\b/i,
    ],
  },
  {
    productId: 'prod-banana',
    patterns: [
      /\bbanana\s*\(\s*sour\s*\)/i,
      /\bsour\s+banana\b/i,
      /\bambul\s+banana\b/i,
      /\bbanana\b/i,
    ],
  },
  { productId: 'prod-papaya', patterns: [/\bpapaw\b/i, /\bpapaya\b/i] },
  { productId: 'prod-pineapple', patterns: [/\bpineapple\b/i] },
  { productId: 'prod-avocado', patterns: [/\bavocado\b/i] },
  { productId: 'prod-mango', patterns: [/\bmango\b/i, /\bkarthakolomban\b/i] },
  { productId: 'prod-watermelon', patterns: [/\bwater\s*melon\b/i] },
];

const MONTHS: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

/**
 * Strictly validates that a URL uses HTTPS, standard port, no credentials,
 * and belongs to an allowlisted official CBSL host.
 */
export function isSafeCbslUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username !== '' || parsed.password !== '') return false;
    if (parsed.port !== '' && parsed.port !== '443') return false;
    return CBSL_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function decodeHtmlAttr(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&#x2F;/gi, '/')
    .replace(/&quot;/gi, '"')
    .trim();
}

/**
 * Finds the latest CBSL Daily Price Report PDF link from the portal HTML.
 * Prefers English (_e.pdf) reports and sorts descending by embedded YYYYMMDD date.
 */
export function extractLatestReportPdfUrl(
  html: string,
  baseUrl: string = CBSL_PORTAL_URL
): string | null {
  if (!html) return null;

  const candidates: { url: string; dateKey: string; isEnglish: boolean }[] = [];
  const seen = new Set<string>();
  const hrefRegex = /href\s*=\s*["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi;

  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null) {
    const rawHref = decodeHtmlAttr(match[1]);
    if (!/price.?report|pricerpt/i.test(rawHref)) continue;

    let resolved: string;
    try {
      resolved = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }

    if (!isSafeCbslUrl(resolved) || seen.has(resolved)) continue;
    seen.add(resolved);

    const dateMatch = resolved.match(/(\d{4})(\d{2})(\d{2})/);
    const dateKey = dateMatch ? `${dateMatch[1]}${dateMatch[2]}${dateMatch[3]}` : '00000000';
    const isEnglish = /_e\.pdf(?:\?|$)/i.test(resolved) || !/_(s|t)\.pdf(?:\?|$)/i.test(resolved);

    candidates.push({ url: resolved, dateKey, isEnglish });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (a.isEnglish !== b.isEnglish) return a.isEnglish ? -1 : 1;
    if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
    return b.url.localeCompare(a.url);
  });

  return candidates[0].url;
}

/**
 * Extracts ISO date (YYYY-MM-DD) from PDF filename or report header text.
 */
export function extractReportDate(rawText: string, reportUrl: string): string {
  const urlMatch = reportUrl.match(/(\d{4})(\d{2})(\d{2})/);
  if (urlMatch) {
    const [, y, m, d] = urlMatch;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  const isoMatch = rawText.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) return isoMatch[0];

  const namedDateMatch = rawText.match(
    /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(20\d{2})\b/i
  );
  if (namedDateMatch) {
    const day = namedDateMatch[1].padStart(2, '0');
    const month = MONTHS[namedDateMatch[2].toLowerCase()];
    const year = namedDateMatch[3];
    if (month) return `${year}-${month}-${day}`;
  }

  return new Date().toISOString().slice(0, 10);
}

/**
 * Extracts positive LKR/kg price numbers from the portion of a table line after the label.
 */
export function extractPriceTokens(segment: string): number[] {
  const cleaned = segment
    .replace(/\b(?:n\.?a\.?|nil|na)\b/gi, ' ')
    .replace(/\s-\s/g, ' ');

  const tokens: number[] = [];
  const numRegex = /\b\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\b|\b\d{2,4}(?:\.\d{1,2})?\b/g;
  let m: RegExpExecArray | null;
  while ((m = numRegex.exec(cleaned)) !== null) {
    const val = Number(m[0].replace(/,/g, ''));
    if (Number.isFinite(val) && val >= 20 && val <= 5000) {
      tokens.push(Math.round(val));
    }
  }
  return tokens;
}

function pickWholesaleAndRetail(values: number[]): {
  wholesalePrice: number;
  retailPrice?: number;
} | null {
  if (values.length === 0) return null;

  // Typical CBSL Daily Price Report row layout:
  // Pettah WS (yesterday, today) | Dambulla WS (yesterday, today) | Pettah RT (yesterday, today) | Narahenpita RT (yesterday, today)
  // Or simplified 4-column layout: Pettah WS, Dambulla WS, Pettah RT, Narahenpita RT
  // Or 2-column layout: Wholesale, Retail
  if (values.length >= 6) {
    const wholesalePrice = values[1];
    const retailCandidate = values[5] ?? values[4];
    return {
      wholesalePrice,
      retailPrice:
        retailCandidate && retailCandidate >= wholesalePrice ? retailCandidate : undefined,
    };
  }

  if (values.length === 4 || values.length === 5) {
    const wholesalePrice = values[0];
    const retailCandidate = values[2];
    return {
      wholesalePrice,
      retailPrice:
        retailCandidate && retailCandidate >= wholesalePrice ? retailCandidate : undefined,
    };
  }

  if (values.length >= 2) {
    const sorted = [...values].sort((a, b) => a - b);
    const wholesalePrice = sorted[0];
    const retailPrice = sorted[sorted.length - 1] > wholesalePrice ? sorted[sorted.length - 1] : undefined;
    return { wholesalePrice, retailPrice };
  }

  return { wholesalePrice: values[0] };
}

/**
 * Parses extracted CBSL Daily Price Report PDF text into structured LankaGovi price updates.
 */
export function parseCbslReportText(rawText: string, reportUrl: string): ParsedCbslReport {
  const reportDate = extractReportDate(rawText, reportUrl);
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 4);

  const found = new Map<string, CbslParsedPriceItem>();

  for (const line of lines) {
    for (const matcher of CBSL_PRODUCT_MATCHERS) {
      if (found.has(matcher.productId)) continue;

      let matchedPattern: RegExpMatchArray | null = null;
      for (const pattern of matcher.patterns) {
        const m = line.match(pattern);
        if (m && (m.index ?? 0) < 35) {
          matchedPattern = m;
          break;
        }
      }
      if (!matchedPattern) continue;

      // Avoid matching imported red/big onion or imported potato rows over local rows when possible
      if (
        (matcher.productId === 'prod-red-onion' ||
          matcher.productId === 'prod-big-onion' ||
          matcher.productId === 'prod-potato') &&
        /\bimported\b|\bimp\.?\b/i.test(line)
      ) {
        continue;
      }

      // Skip narrative/prose sentences rather than table rows
      if (line.length > 180) continue;

      const startIdx = (matchedPattern.index ?? 0) + matchedPattern[0].length;
      const tail = line.slice(startIdx);
      const numbers = extractPriceTokens(tail);
      const picked = pickWholesaleAndRetail(numbers);
      if (!picked) continue;

      found.set(matcher.productId, {
        productId: matcher.productId,
        matchedLabel: matchedPattern[0],
        wholesalePrice: picked.wholesalePrice,
        retailPrice: picked.retailPrice,
        marketHint: 'pettah',
      });
    }
  }

  return {
    reportDate,
    reportUrl,
    items: Array.from(found.values()),
  };
}
