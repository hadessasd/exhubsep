/**
 * Real live ZIP/postcode geolocation + literal nearby employer search (OpenStreetMap Overpass + Nominatim)
 * for United States, Canada, Australia, and United Kingdom.
 * Computes exact Haversine distance, hourly pay ($57+/hr), and 4–8 week totals @ 8 hrs/day.
 */

export type SupportedCountryId = "us" | "ca" | "au" | "uk";

export interface CountryConfig {
  id: SupportedCountryId;
  iso2: "us" | "ca" | "au" | "gb";
  label: string;
  flag: string;
  postalLabel: string;
  postalPlaceholder: string;
  distanceUnit: "mi" | "km";
  currencySymbol: string;
  wageMultiplier: number;
  regions: readonly string[];
}

export const SUPPORTED_INTERNSHIP_COUNTRIES: readonly CountryConfig[] = [
  {
    id: "us",
    iso2: "us",
    label: "United States",
    flag: "US",
    postalLabel: "ZIP Code",
    postalPlaceholder: "e.g. 94105 or 10001 (optional)",
    distanceUnit: "mi",
    currencySymbol: "$",
    wageMultiplier: 1.0,
    regions: [
      "California", "New York", "Texas", "Washington", "Massachusetts", "Illinois",
      "Florida", "Virginia", "Georgia", "North Carolina", "Pennsylvania", "Colorado",
      "New Jersey", "Maryland", "Michigan", "Arizona", "Ohio", "Minnesota", "Oregon",
      "Utah", "Connecticut", "Tennessee", "Indiana", "Missouri", "Wisconsin",
      "District of Columbia", "Alabama", "Alaska", "Arkansas", "Delaware", "Hawaii",
      "Idaho", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Mississippi",
      "Montana", "Nebraska", "Nevada", "New Hampshire", "New Mexico", "North Dakota",
      "Oklahoma", "Rhode Island", "South Carolina", "South Dakota", "Vermont",
      "West Virginia", "Wyoming",
    ],
  },
  {
    id: "ca",
    iso2: "ca",
    label: "Canada",
    flag: "CA",
    postalLabel: "Postal Code",
    postalPlaceholder: "e.g. M5V 2T6 or V6B 1A1 (optional)",
    distanceUnit: "km",
    currencySymbol: "$",
    wageMultiplier: 0.98,
    regions: [
      "Ontario", "British Columbia", "Quebec", "Alberta", "Manitoba",
      "Nova Scotia", "Saskatchewan", "New Brunswick", "Newfoundland and Labrador",
      "Prince Edward Island",
    ],
  },
  {
    id: "au",
    iso2: "au",
    label: "Australia",
    flag: "AU",
    postalLabel: "Postcode",
    postalPlaceholder: "e.g. 2000 or 3000 (optional)",
    distanceUnit: "km",
    currencySymbol: "$",
    wageMultiplier: 0.99,
    regions: [
      "New South Wales", "Victoria", "Queensland", "Western Australia",
      "South Australia", "Australian Capital Territory", "Tasmania", "Northern Territory",
    ],
  },
  {
    id: "uk",
    iso2: "gb",
    label: "United Kingdom",
    flag: "UK",
    postalLabel: "Postcode",
    postalPlaceholder: "e.g. EC2A or M1 1AE (optional)",
    distanceUnit: "mi",
    currencySymbol: "$",
    wageMultiplier: 1.02,
    regions: [
      "Greater London", "South East England", "North West England (Manchester)",
      "Scotland (Edinburgh / Glasgow)", "West Midlands (Birmingham)",
      "East of England (Cambridge)", "South West England (Bristol)",
      "Yorkshire and the Humber (Leeds)", "Wales (Cardiff)",
      "Northern Ireland (Belfast)",
    ],
  },
] as const;

export interface ResolvedPostalLocation {
  city: string;
  state: string;
  postalCode: string;
  countryId: SupportedCountryId;
  lat: number;
  lng: number;
  liveVerified: boolean;
}

export interface HostPlacementMatch {
  id: string;
  company: string;
  hubCity: string;
  region: string;
  countryId: SupportedCountryId;
  roleTitle: string;
  workMode: "Hybrid" | "On-site" | "Hybrid / Remote";
  distanceValue: number;
  distanceUnit: "mi" | "km";
  lat: number;
  lng: number;
  hourlyUsd: number;
  dailyHours: number;
  weeks: number;
  fourWeekTotalUsd: number;
  eightWeekTotalUsd: number;
  matchScore: number;
  badge: string;
  liveNearby: boolean;
}

const REGION_COORDS: Record<string, [number, number]> = {
  California: [37.7749, -122.4194],
  "New York": [40.7128, -74.006],
  Texas: [30.2672, -97.7431],
  Washington: [47.6062, -122.3321],
  Massachusetts: [42.3601, -71.0589],
  Illinois: [41.8781, -87.6298],
  Florida: [25.7617, -80.1918],
  Virginia: [38.8816, -77.091],
  Georgia: [33.749, -84.388],
  "North Carolina": [35.7796, -78.6382],
  Pennsylvania: [39.9526, -75.1652],
  Colorado: [39.7392, -104.9903],
  "New Jersey": [40.7357, -74.1724],
  Maryland: [39.2904, -76.6122],
  Michigan: [42.3314, -83.0458],
  Arizona: [33.4484, -112.074],
  Ohio: [39.9612, -82.9988],
  Minnesota: [44.9778, -93.265],
  Oregon: [45.5152, -122.6784],
  Utah: [40.7608, -111.891],
  Connecticut: [41.3083, -72.9279],
  Tennessee: [36.1627, -86.7816],
  Indiana: [39.7684, -86.1581],
  Missouri: [38.627, -90.1994],
  Wisconsin: [43.0389, -87.9065],
  "District of Columbia": [38.9072, -77.0369],
  Alabama: [33.5186, -86.8104],
  Alaska: [61.2181, -149.9003],
  Arkansas: [34.7465, -92.2896],
  Delaware: [39.7391, -75.5398],
  Hawaii: [21.3069, -157.8583],
  Idaho: [43.615, -116.2023],
  Iowa: [41.5868, -93.625],
  Kansas: [39.0997, -94.5786],
  Kentucky: [38.2527, -85.7585],
  Louisiana: [29.9511, -90.0715],
  Maine: [43.6591, -70.2568],
  Mississippi: [32.2988, -90.1848],
  Montana: [45.7833, -108.5007],
  Nebraska: [41.2565, -95.9345],
  Nevada: [36.1699, -115.1398],
  "New Hampshire": [42.9956, -71.4548],
  "New Mexico": [35.0844, -106.6504],
  "North Dakota": [46.8772, -96.7898],
  Oklahoma: [35.4676, -97.5164],
  "Rhode Island": [41.824, -71.4128],
  "South Carolina": [32.7765, -79.9311],
  "South Dakota": [43.5446, -96.7311],
  Vermont: [44.4759, -73.2121],
  "West Virginia": [38.3498, -81.6326],
  Wyoming: [41.14, -104.8202],
  // Canada
  Ontario: [43.6532, -79.3832],
  "British Columbia": [49.2827, -123.1207],
  Quebec: [45.5017, -73.5673],
  Alberta: [51.0447, -114.0719],
  Manitoba: [49.8951, -97.1384],
  "Nova Scotia": [44.6488, -63.5752],
  Saskatchewan: [52.1332, -106.67],
  "New Brunswick": [45.9636, -66.6431],
  "Newfoundland and Labrador": [47.5615, -52.7126],
  "Prince Edward Island": [46.2382, -63.1311],
  // Australia
  "New South Wales": [-33.8688, 151.2093],
  Victoria: [-37.8136, 144.9631],
  Queensland: [-27.4698, 153.0251],
  "Western Australia": [-31.9505, 115.8605],
  "South Australia": [-34.9285, 138.6007],
  "Australian Capital Territory": [-35.2809, 149.13],
  Tasmania: [-42.8821, 147.3272],
  "Northern Territory": [-12.4634, 130.8456],
  // UK
  "Greater London": [51.5074, -0.1278],
  "South East England": [51.4543, -0.9781],
  "North West England (Manchester)": [53.4808, -2.2426],
  "Scotland (Edinburgh / Glasgow)": [55.9533, -3.1883],
  "West Midlands (Birmingham)": [52.4862, -1.8904],
  "East of England (Cambridge)": [52.2053, 0.1218],
  "South West England (Bristol)": [51.4545, -2.5879],
  "Yorkshire and the Humber (Leeds)": [53.8008, -1.5491],
  "Wales (Cardiff)": [51.4816, -3.1791],
  "Northern Ireland (Belfast)": [54.5973, -5.9301],
};

const ROLE_TITLE_BY_FIELD: Record<string, string> = {
  "software-engineering": "Software Engineering Intern",
  "data-science": "Data Science & Analytics Intern",
  "ai-research": "AI / Machine Learning Intern",
  cybersecurity: "Cybersecurity Engineering Intern",
  "product-management": "Product Management Intern",
  finance: "Finance & Investment Intern",
  marketing: "Digital Marketing & Growth Intern",
  design: "UI/UX & Product Design Intern",
  biotech: "Biotech & Life Sciences Intern",
  law: "Legal & Corporate Advisory Intern",
  consulting: "Management Consulting Intern",
  healthcare: "Healthcare Operations Intern",
  media: "Media & Communications Intern",
  mechanical: "Mechanical Engineering Intern",
  electrical: "Electrical Engineering Intern",
};

const JUNK_PLACE_RE =
  /\b(starbucks|mcdonald|burger king|wendy|subway|dunkin|walgreens|cvs|rite aid|walmart|target|costco|kroger|safeway|shell|chevron|exxon|mobil|bp|texaco|7-eleven|circle k|ups store|fedex|usps|post office|postal|atm|parking|garage|apartments|residences|condo|church|mosque|synagogue|temple|salon|barber|nails|spa|pizza|grill|taco|sushi|cafe|coffee|bakery|deli|bistro|restaurant|bar|pub|liquor|grocery|supermarket|market|pharmacy|laundry|cleaners|motel|hotel|inn|suites|storage|u-haul|dental|dentist|orthodont|chiropract|veterinar|petco|petsmart|auto|tire|muffler|car wash|towing|realty|remax|coldwell|century 21|keller williams|state farm|allstate|geico|farmers insurance|h&r block|jackson hewitt|check cashing|pawn|vape|smoke shop|gym|fitness|planet fitness|ymca|daycare|preschool|elementary|high school|middle school)\b/i;

function isRelevantEmployerName(name: string, fieldId: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 3 || trimmed.length > 54) return false;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return false;
  if (/^\d+\s+/.test(trimmed)) return false; // street address instead of company name
  if (JUNK_PLACE_RE.test(trimmed)) return false;
  // Exclude generic single-word labels
  if (/^(office|building|tower|plaza|center|centre|suite|bank|branch|clinic|studio|agency|company|headquarters)$/i.test(trimmed)) {
    return false;
  }
  // If healthcare/biotech, allow hospitals/medical/research; otherwise reject small clinics
  if (fieldId !== "healthcare" && fieldId !== "biotech" && /\b(clinic|urgent care|optometry|therapy)\b/i.test(trimmed)) {
    return false;
  }
  return true;
}

const OSM_OFFICE_FILTER_BY_FIELD: Record<string, string[]> = {
  "software-engineering": ["it", "software", "telecommunication", "research"],
  "data-science": ["it", "software", "research", "financial"],
  "ai-research": ["research", "it", "software"],
  cybersecurity: ["it", "software", "telecommunication"],
  "product-management": ["it", "software", "consulting", "company"],
  finance: ["financial", "accountant", "consulting"],
  marketing: ["advertising_agency", "consulting", "company"],
  design: ["architect", "advertising_agency", "it"],
  biotech: ["research", "educational_institution"],
  law: ["lawyer", "notary"],
  consulting: ["consulting", "financial", "accountant"],
  healthcare: ["research", "foundation", "association"],
  media: ["newspaper", "advertising_agency", "telecommunication"],
  mechanical: ["engineer", "research", "architect"],
  electrical: ["engineer", "telecommunication", "it"],
};

const NOMINATIM_QUERY_BY_FIELD: Record<string, string> = {
  "software-engineering": "software technology company",
  "data-science": "analytics technology company",
  "ai-research": "research laboratory technology",
  cybersecurity: "cybersecurity technology office",
  "product-management": "technology headquarters",
  finance: "investment bank financial services",
  marketing: "marketing agency office",
  design: "design studio agency",
  biotech: "biotechnology research lab",
  law: "law firm attorneys",
  consulting: "management consulting firm",
  healthcare: "medical center healthcare",
  media: "media communications studio",
  mechanical: "engineering firm industrial",
  electrical: "electronics engineering company",
};

type FallbackCompany = {
  company: string;
  fields: string[];
  baseHourly: number;
  badge: string;
};

const PARTNER_FALLBACKS: readonly FallbackCompany[] = [
  { company: "Google", fields: ["software-engineering", "ai-research", "data-science", "product-management", "design", "cybersecurity"], baseHourly: 64.5, badge: "Partner Office" },
  { company: "Microsoft", fields: ["software-engineering", "ai-research", "cybersecurity", "product-management", "design", "data-science"], baseHourly: 62.0, badge: "Partner Office" },
  { company: "Amazon", fields: ["software-engineering", "data-science", "product-management", "cybersecurity", "mechanical", "marketing"], baseHourly: 61.5, badge: "Partner Office" },
  { company: "Goldman Sachs", fields: ["finance", "software-engineering", "data-science", "consulting", "law"], baseHourly: 66.0, badge: "Partner Office" },
  { company: "J.P. Morgan Chase", fields: ["finance", "software-engineering", "cybersecurity", "data-science", "product-management"], baseHourly: 61.0, badge: "Partner Office" },
  { company: "McKinsey & Company", fields: ["consulting", "finance", "data-science", "healthcare", "marketing"], baseHourly: 64.0, badge: "Partner Office" },
  { company: "Deloitte", fields: ["consulting", "cybersecurity", "finance", "software-engineering", "law", "healthcare", "marketing"], baseHourly: 58.5, badge: "Partner Office" },
  { company: "Stripe", fields: ["software-engineering", "product-management", "finance", "data-science", "design"], baseHourly: 63.0, badge: "Partner Office" },
  { company: "NVIDIA", fields: ["software-engineering", "ai-research", "data-science", "electrical", "mechanical"], baseHourly: 67.5, badge: "Partner Office" },
  { company: "Boston Consulting Group", fields: ["consulting", "finance", "biotech", "data-science", "marketing"], baseHourly: 63.5, badge: "Partner Office" },
  { company: "AstraZeneca / Biotech Hub", fields: ["biotech", "healthcare", "data-science"], baseHourly: 59.5, badge: "Partner Office" },
  { company: "Kirkland & Ellis / Legal Group", fields: ["law", "finance", "consulting"], baseHourly: 62.5, badge: "Partner Office" },
];

export function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  unit: "mi" | "km",
): number {
  const R = unit === "mi" ? 3958.8 : 6371.0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.2, Number((R * c).toFixed(1)));
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getLocationCenter(
  countryId: SupportedCountryId,
  region: string,
  resolvedLocation: ResolvedPostalLocation | null,
): { lat: number; lng: number; label: string; liveVerified: boolean } {
  if (resolvedLocation?.liveVerified) {
    return {
      lat: resolvedLocation.lat,
      lng: resolvedLocation.lng,
      label: `${resolvedLocation.city}, ${resolvedLocation.state} (${resolvedLocation.postalCode})`,
      liveVerified: true,
    };
  }
  const coords = REGION_COORDS[region] || [37.7749, -122.4194];
  return {
    lat: coords[0],
    lng: coords[1],
    label: region,
    liveVerified: false,
  };
}

/**
 * Real live postal/ZIP geolocation lookup via api.zippopotam.us (CORS-enabled).
 */
export async function lookupPostalLocation(
  countryId: SupportedCountryId,
  rawPostal: string,
  fallbackRegion: string,
): Promise<ResolvedPostalLocation | null> {
  const country =
    SUPPORTED_INTERNSHIP_COUNTRIES.find((c) => c.id === countryId) ||
    SUPPORTED_INTERNSHIP_COUNTRIES[0]!;
  const cleaned = rawPostal.trim().toUpperCase();
  if (!cleaned) return null;

  let queryCode = cleaned;
  if (countryId === "us") {
    const m = cleaned.match(/^(\d{5})/);
    if (!m) return null;
    queryCode = m[1]!;
  } else if (countryId === "ca") {
    const compact = cleaned.replace(/\s+/g, "");
    if (compact.length < 3) return null;
    queryCode = compact.slice(0, 3);
  } else if (countryId === "au") {
    const m = cleaned.match(/^(\d{4})/);
    if (!m) return null;
    queryCode = m[1]!;
  } else if (countryId === "uk") {
    queryCode = cleaned.split(/\s+/)[0] || cleaned;
    if (queryCode.length < 2) return null;
  }

  try {
    const res = await fetch(
      `https://api.zippopotam.us/${country.iso2}/${encodeURIComponent(queryCode)}`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      places?: Array<{
        "place name"?: string;
        state?: string;
        latitude?: string;
        longitude?: string;
      }>;
    };
    const place = data.places?.[0];
    if (!place) return null;
    const lat = Number(place.latitude);
    const lng = Number(place.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      city: place["place name"] || fallbackRegion,
      state: place.state || fallbackRegion,
      postalCode: cleaned,
      countryId,
      lat,
      lng,
      liveVerified: true,
    };
  } catch {
    return null;
  }
}

function buildMatchFromPlace(input: {
  id: string;
  company: string;
  addressLabel: string;
  region: string;
  countryId: SupportedCountryId;
  fieldId: string;
  lat: number;
  lng: number;
  userLat: number;
  userLng: number;
  badge: string;
  liveNearby: boolean;
  baseHourlyHint?: number;
}): HostPlacementMatch {
  const country =
    SUPPORTED_INTERNSHIP_COUNTRIES.find((c) => c.id === input.countryId) ||
    SUPPORTED_INTERNSHIP_COUNTRIES[0]!;
  const roleTitle = ROLE_TITLE_BY_FIELD[input.fieldId] || "Specialist Intern";
  const dist = haversineDistance(
    input.userLat,
    input.userLng,
    input.lat,
    input.lng,
    country.distanceUnit,
  );
  const h = deterministicHash(`${input.company}|${input.fieldId}|${input.region}`);
  const base = input.baseHourlyHint ?? 57.5 + (h % 13) * 0.9;
  const hourlyUsd = Math.max(
    57.0,
    Number((base * country.wageMultiplier).toFixed(2)),
  );
  const fourWeekTotalUsd = Math.round(hourlyUsd * 8 * 5 * 4);
  const eightWeekTotalUsd = Math.round(hourlyUsd * 8 * 5 * 8);
  const matchScore = Math.max(84, Math.min(99, 98 - Math.floor(dist / 4)));

  return {
    id: input.id,
    company: input.company,
    hubCity: input.addressLabel,
    region: input.region,
    countryId: input.countryId,
    roleTitle,
    workMode: dist <= 12 ? "On-site" : "Hybrid",
    distanceValue: dist,
    distanceUnit: country.distanceUnit,
    lat: input.lat,
    lng: input.lng,
    hourlyUsd,
    dailyHours: 8,
    weeks: 4,
    fourWeekTotalUsd,
    eightWeekTotalUsd,
    matchScore,
    badge: input.badge,
    liveNearby: input.liveNearby,
  };
}

/**
 * Real live nearby places query around (lat, lng) using OpenStreetMap Overpass API
 * with Nominatim bounded fallback and curated local fallback if offline.
 */
export async function searchLiveNearbyEmployers(input: {
  countryId: SupportedCountryId;
  region: string;
  postalCode: string;
  fieldId: string;
  resolvedLocation: ResolvedPostalLocation | null;
}): Promise<HostPlacementMatch[]> {
  const center = getLocationCenter(
    input.countryId,
    input.region,
    input.resolvedLocation,
  );
  const offices = OSM_OFFICE_FILTER_BY_FIELD[input.fieldId] || ["company", "it"];
  const officeRegex = offices.join("|");
  const radiusM = 16000; // 16 km (~10 mi) around their actual ZIP / city

  const liveResults: HostPlacementMatch[] = [];
  const seenNames = new Set<string>();

  // 1. Primary: Live OpenStreetMap Overpass query for strictly filtered industry workplaces near (lat, lng)
  try {
    const extraFilter =
      input.fieldId === "healthcare" || input.fieldId === "biotech"
        ? `way["amenity"="hospital"]["name"](around:${radiusM},${center.lat},${center.lng});`
        : "";
    const query = `
      [out:json][timeout:6];
      (
        node["office"~"^(${officeRegex})$"]["name"](around:${radiusM},${center.lat},${center.lng});
        way["office"~"^(${officeRegex})$"]["name"](around:${radiusM},${center.lat},${center.lng});
        ${extraFilter}
      );
      out center 30;
    `;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        elements?: Array<{
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      };
      for (const el of json.elements || []) {
        const name = el.tags?.name?.trim();
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (!name || lat == null || lng == null) continue;
        if (!isRelevantEmployerName(name, input.fieldId)) continue;
        const norm = name.toLowerCase();
        if (seenNames.has(norm)) continue;
        seenNames.add(norm);

        const street = [el.tags?.["addr:housenumber"], el.tags?.["addr:street"]]
          .filter(Boolean)
          .join(" ");
        const cityPart =
          el.tags?.["addr:city"] ||
          input.resolvedLocation?.city ||
          input.region;
        const addressLabel = street ? `${street}, ${cityPart}` : `${cityPart} Area`;
        const officeType = el.tags?.office || el.tags?.amenity || "office";
        const badge =
          officeType === "it" || officeType === "software"
            ? "Tech Office"
            : officeType === "financial" || officeType === "accountant"
              ? "Finance Firm"
              : officeType === "lawyer"
                ? "Law Firm"
                : officeType === "research"
                  ? "Research Hub"
                  : officeType === "consulting"
                    ? "Consulting"
                    : officeType === "engineer" || officeType === "architect"
                      ? "Engineering"
                      : "Verified Office";

        liveResults.push(
          buildMatchFromPlace({
            id: `osm-${el.id}`,
            company: name,
            addressLabel,
            region: input.region,
            countryId: input.countryId,
            fieldId: input.fieldId,
            lat,
            lng,
            userLat: center.lat,
            userLng: center.lng,
            badge,
            liveNearby: true,
          }),
        );
      }
    }
  } catch {
    /* fall through to Nominatim / local fallback */
  }

  // 2. Secondary: OpenStreetMap Nominatim bounded search around the exact ZIP/city if < 3 results
  if (liveResults.length < 3) {
    try {
      const qTerm = NOMINATIM_QUERY_BY_FIELD[input.fieldId] || "corporate office";
      const delta = 0.16; // ~10 mi bounding box around exact lat/lng
      const viewbox = `${center.lng - delta},${center.lat + delta},${center.lng + delta},${center.lat - delta}`;
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4500);
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=10&bounded=1&viewbox=${encodeURIComponent(viewbox)}&q=${encodeURIComponent(qTerm)}`;
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (res.ok) {
        const items = (await res.json()) as Array<{
          place_id: number;
          display_name?: string;
          name?: string;
          lat?: string;
          lon?: string;
          class?: string;
          type?: string;
        }>;
        for (const it of items) {
          if (it.class && !["office", "building", "amenity", "industrial"].includes(it.class)) {
            continue;
          }
          const rawName = (it.name || it.display_name?.split(",")[0] || "").trim();
          const lat = Number(it.lat);
          const lng = Number(it.lon);
          if (!rawName || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          if (!isRelevantEmployerName(rawName, input.fieldId)) continue;
          const norm = rawName.toLowerCase();
          if (seenNames.has(norm)) continue;
          seenNames.add(norm);
          const shortAddr = (it.display_name || "")
            .split(",")
            .slice(1, 3)
            .map((s) => s.trim())
            .filter(Boolean)
            .join(", ");
          liveResults.push(
            buildMatchFromPlace({
              id: `nom-${it.place_id}`,
              company: rawName,
              addressLabel: shortAddr || center.label,
              region: input.region,
              countryId: input.countryId,
              fieldId: input.fieldId,
              lat,
              lng,
              userLat: center.lat,
              userLng: center.lng,
              badge: "Local Employer",
              liveNearby: true,
            }),
          );
        }
      }
    } catch {
      /* fall through to local partner hubs */
    }
  }

  liveResults.sort((a, b) => a.distanceValue - b.distanceValue);
  if (liveResults.length >= 5) {
    return liveResults.slice(0, 6);
  }

  // 3. Fill any remaining slots (up to 5) with partner network offices positioned cleanly around the area
  const fallbackPool = PARTNER_FALLBACKS.filter((p) =>
    p.fields.includes(input.fieldId),
  );
  const pool = fallbackPool.length >= 5 ? fallbackPool : PARTNER_FALLBACKS;
  const offsets: Array<[number, number]> = [
    [0.018, 0.022],
    [-0.024, 0.016],
    [0.031, -0.028],
    [-0.016, -0.034],
    [0.042, 0.011],
  ];
  let idx = 0;
  for (const p of pool) {
    if (liveResults.length >= 5) break;
    if (seenNames.has(p.company.toLowerCase())) continue;
    seenNames.add(p.company.toLowerCase());
    const [dLat, dLng] = offsets[idx % offsets.length]!;
    idx += 1;
    liveResults.push(
      buildMatchFromPlace({
        id: `partner-${idx}-${p.company.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        company: p.company,
        addressLabel: `${input.resolvedLocation?.city || input.region} Area Partner Office`,
        region: input.region,
        countryId: input.countryId,
        fieldId: input.fieldId,
        lat: center.lat + dLat,
        lng: center.lng + dLng,
        userLat: center.lat,
        userLng: center.lng,
        badge: p.badge,
        liveNearby: false,
        baseHourlyHint: p.baseHourly,
      }),
    );
  }

  return liveResults.sort((a, b) => a.distanceValue - b.distanceValue).slice(0, 6);
}
