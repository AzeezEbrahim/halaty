/**
 * Server-side IP geolocation.
 *
 * Strategy (works in both dev with cloudflared and prod behind Cloudflare CDN):
 * 1. Use Cloudflare headers (CF-IPCountry) — always available behind Cloudflare
 * 2. Enrich with ip-api.com for lat/lng/city — free, no key, server-side only
 * 3. If ip-api fails, fall back to approximate country center coordinates
 */

export interface GeoResult {
  latitude: number;
  longitude: number;
  city: string;
  country_code: string;
}

export interface GeoHeaders {
  cfCountry?: string | null;
  ip?: string | null;
}

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^::1$/,
  /^0\.0\.0\.0$/,
  /^1::$/,
  /^fc00:/i,
  /^fd00:/i,
  /^fe80:/i,
  /^localhost$/i,
];

function isPrivateIp(ip: string): boolean {
  return PRIVATE_IP_PATTERNS.some((pattern) => pattern.test(ip));
}

/**
 * Approximate center coordinates for countries.
 * Covers common regions — extend as needed.
 */
const COUNTRY_CENTERS: Record<string, [number, number]> = {
  SA: [45.08, 23.89], // Saudi Arabia
  AE: [53.85, 23.42], // UAE
  KW: [47.48, 29.31], // Kuwait
  BH: [50.55, 26.07], // Bahrain
  QA: [51.18, 25.35], // Qatar
  OM: [55.92, 21.47], // Oman
  IQ: [44.37, 33.22], // Iraq
  JO: [36.24, 30.59], // Jordan
  EG: [30.80, 26.82], // Egypt
  LB: [35.86, 33.87], // Lebanon
  SY: [38.99, 34.80], // Syria
  PS: [35.23, 31.95], // Palestine
  YE: [48.52, 15.55], // Yemen
  LY: [17.23, 26.34], // Libya
  TN: [9.54, 33.89],  // Tunisia
  DZ: [1.66, 28.03],  // Algeria
  MA: [-7.09, 31.79], // Morocco
  SD: [30.22, 12.86], // Sudan
  TR: [35.24, 38.96], // Turkey
  IR: [53.69, 32.43], // Iran
  PK: [69.35, 30.38], // Pakistan
  IN: [78.96, 20.59], // India
  US: [-95.71, 37.09], // United States
  GB: [-3.44, 55.38],  // United Kingdom
  DE: [10.45, 51.17],  // Germany
  FR: [2.21, 46.23],   // France
  CA: [-106.35, 56.13], // Canada
  AU: [133.78, -25.27], // Australia
  BR: [-51.93, -14.24], // Brazil
  CN: [104.20, 35.86],  // China
  JP: [138.25, 36.20],  // Japan
  KR: [127.77, 35.91],  // South Korea
  RU: [105.32, 61.52],  // Russia
  ZA: [22.94, -30.56],  // South Africa
  NG: [8.68, 9.08],     // Nigeria
  MX: [-102.55, 23.63], // Mexico
  IT: [12.57, 41.87],   // Italy
  ES: [-3.75, 40.46],   // Spain
  NL: [5.29, 52.13],    // Netherlands
  SE: [18.64, 60.13],   // Sweden
  MY: [101.98, 4.21],   // Malaysia
  ID: [113.92, -0.79],  // Indonesia
  TH: [100.99, 15.87],  // Thailand
  PH: [121.77, 12.88],  // Philippines
  SG: [103.82, 1.35],   // Singapore
};

/**
 * Try ip-api.com for precise geolocation (city + lat/lng).
 */
async function ipApiLookup(ip: string): Promise<GeoResult | null> {
  if (isPrivateIp(ip)) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,lat,lon,city,countryCode`,
      { signal: controller.signal },
    );

    clearTimeout(timeout);

    if (!response.ok) return null;

    const data = await response.json();

    if (data.status !== "success" || !data.lat || !data.lon) return null;

    return {
      latitude: data.lat,
      longitude: data.lon,
      city: data.city ?? "",
      country_code: data.countryCode ?? "",
    };
  } catch (err) {
    console.warn("[geocode] ip-api.com failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Resolve geolocation using Cloudflare headers + ip-api.com fallback.
 */
export async function geocodeIp(headers: GeoHeaders): Promise<GeoResult | null> {
  const { cfCountry, ip } = headers;

  // 1. Try ip-api.com for precise lat/lng/city
  if (ip && !isPrivateIp(ip)) {
    const precise = await ipApiLookup(ip);
    if (precise) return precise;
  }

  // 2. Fall back to Cloudflare country header + approximate center
  if (cfCountry && cfCountry !== "XX" && cfCountry !== "T1") {
    const center = COUNTRY_CENTERS[cfCountry];
    if (center) {
      return {
        latitude: center[1],
        longitude: center[0],
        city: "",
        country_code: cfCountry,
      };
    }
    // Unknown country code but still valid — place at 0,0 with country
    return {
      latitude: 0,
      longitude: 0,
      city: "",
      country_code: cfCountry,
    };
  }

  return null;
}
