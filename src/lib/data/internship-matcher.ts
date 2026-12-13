/**
 * Internship location auto-matcher for US, Canada, Australia, and United Kingdom.
 * Computes closest top host employers by country, state/province/region, and ZIP/postal code,
 * plus estimated hourly pay and 4-week total pay (averaging 8 hours/day = 160 hours).
 */

export type SupportedCountryId = "us" | "ca" | "au" | "uk";

export interface CountryConfig {
  id: SupportedCountryId;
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
    label: "United States",
    flag: "US",
    postalLabel: "ZIP Code",
    postalPlaceholder: "e.g. 94105 or 10001",
    distanceUnit: "mi",
    currencySymbol: "$",
    wageMultiplier: 1.0,
    regions: [
      "California",
      "New York",
      "Texas",
      "Washington",
      "Massachusetts",
      "Illinois",
      "Florida",
      "Virginia",
      "Georgia",
      "North Carolina",
      "Pennsylvania",
      "Colorado",
      "New Jersey",
      "Maryland",
      "Michigan",
      "Arizona",
      "Ohio",
      "Minnesota",
      "Oregon",
      "Utah",
      "Connecticut",
      "Tennessee",
      "Indiana",
      "Missouri",
      "Wisconsin",
      "District of Columbia",
      "Alabama",
      "Alaska",
      "Arkansas",
      "Delaware",
      "Hawaii",
      "Idaho",
      "Iowa",
      "Kansas",
      "Kentucky",
      "Louisiana",
      "Maine",
      "Mississippi",
      "Montana",
      "Nebraska",
      "Nevada",
      "New Hampshire",
      "New Mexico",
      "North Dakota",
      "Oklahoma",
      "Rhode Island",
      "South Carolina",
      "South Dakota",
      "Vermont",
      "West Virginia",
      "Wyoming",
    ],
  },
  {
    id: "ca",
    label: "Canada",
    flag: "CA",
    postalLabel: "Postal Code",
    postalPlaceholder: "e.g. M5V 2T6 or V6B 1A1",
    distanceUnit: "km",
    currencySymbol: "$",
    wageMultiplier: 0.96,
    regions: [
      "Ontario",
      "British Columbia",
      "Quebec",
      "Alberta",
      "Manitoba",
      "Nova Scotia",
      "Saskatchewan",
      "New Brunswick",
      "Newfoundland and Labrador",
      "Prince Edward Island",
    ],
  },
  {
    id: "au",
    label: "Australia",
    flag: "AU",
    postalLabel: "Postcode",
    postalPlaceholder: "e.g. 2000 or 3000",
    distanceUnit: "km",
    currencySymbol: "$",
    wageMultiplier: 0.98,
    regions: [
      "New South Wales",
      "Victoria",
      "Queensland",
      "Western Australia",
      "South Australia",
      "Australian Capital Territory",
      "Tasmania",
      "Northern Territory",
    ],
  },
  {
    id: "uk",
    label: "United Kingdom",
    flag: "UK",
    postalLabel: "Postcode",
    postalPlaceholder: "e.g. EC2A 3AR or M1 1AE",
    distanceUnit: "mi",
    currencySymbol: "$",
    wageMultiplier: 1.02,
    regions: [
      "Greater London",
      "South East England",
      "North West England (Manchester)",
      "Scotland (Edinburgh / Glasgow)",
      "West Midlands (Birmingham)",
      "East of England (Cambridge)",
      "South West England (Bristol)",
      "Yorkshire and the Humber (Leeds)",
      "Wales (Cardiff)",
      "Northern Ireland (Belfast)",
    ],
  },
] as const;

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
  hourlyUsd: number;
  dailyHours: number;
  weeks: number;
  fourWeekTotalUsd: number;
  eightWeekTotalUsd: number;
  matchScore: number;
  badge: string;
}

type CompanyHub = {
  company: string;
  fields: string[];
  countryId: SupportedCountryId;
  region: string;
  hubCity: string;
  postalPrefix: string;
  baseHourly: number;
  workMode: "Hybrid" | "On-site" | "Hybrid / Remote";
  badge: string;
};

const COMPANY_HUBS: readonly CompanyHub[] = [
  // United States — Tech, AI, Data, Product, Design, Cyber
  { company: "Google", fields: ["software-engineering", "ai-research", "data-science", "product-management", "design", "cybersecurity"], countryId: "us", region: "California", hubCity: "Mountain View / San Francisco, CA", postalPrefix: "94", baseHourly: 64.5, workMode: "Hybrid", badge: "Top Tech Hub" },
  { company: "NVIDIA", fields: ["software-engineering", "ai-research", "data-science", "electrical", "mechanical"], countryId: "us", region: "California", hubCity: "Santa Clara, CA", postalPrefix: "95", baseHourly: 68.0, workMode: "Hybrid", badge: "AI Leader" },
  { company: "Stripe", fields: ["software-engineering", "product-management", "finance", "data-science", "design"], countryId: "us", region: "California", hubCity: "South San Francisco, CA", postalPrefix: "94", baseHourly: 63.0, workMode: "Hybrid / Remote", badge: "Fintech" },
  { company: "Meta", fields: ["software-engineering", "ai-research", "data-science", "design", "marketing", "product-management"], countryId: "us", region: "California", hubCity: "Menlo Park / Los Angeles, CA", postalPrefix: "90", baseHourly: 65.0, workMode: "Hybrid", badge: "High Pay" },
  { company: "Amazon", fields: ["software-engineering", "data-science", "product-management", "cybersecurity", "mechanical", "marketing"], countryId: "us", region: "Washington", hubCity: "Seattle / Bellevue, WA", postalPrefix: "98", baseHourly: 61.5, workMode: "Hybrid", badge: "Fast Placement" },
  { company: "Microsoft", fields: ["software-engineering", "ai-research", "cybersecurity", "product-management", "design", "data-science"], countryId: "us", region: "Washington", hubCity: "Redmond, WA", postalPrefix: "98", baseHourly: 62.0, workMode: "Hybrid", badge: "Enterprise" },
  { company: "Goldman Sachs", fields: ["finance", "software-engineering", "data-science", "consulting", "law"], countryId: "us", region: "New York", hubCity: "Manhattan, NY", postalPrefix: "10", baseHourly: 66.0, workMode: "On-site", badge: "Wall Street" },
  { company: "J.P. Morgan Chase", fields: ["finance", "software-engineering", "cybersecurity", "data-science", "product-management"], countryId: "us", region: "New York", hubCity: "Midtown New York, NY", postalPrefix: "10", baseHourly: 61.0, workMode: "Hybrid", badge: "Global Bank" },
  { company: "McKinsey & Company", fields: ["consulting", "finance", "data-science", "healthcare", "marketing"], countryId: "us", region: "New York", hubCity: "New York, NY", postalPrefix: "10", baseHourly: 64.0, workMode: "Hybrid", badge: "MBB" },
  { company: "Datadog", fields: ["software-engineering", "cybersecurity", "data-science", "product-management"], countryId: "us", region: "New York", hubCity: "Times Square, NY", postalPrefix: "10", baseHourly: 60.5, workMode: "Hybrid", badge: "Cloud Scale" },
  { company: "Tesla", fields: ["software-engineering", "mechanical", "electrical", "ai-research", "data-science"], countryId: "us", region: "Texas", hubCity: "Austin, TX", postalPrefix: "78", baseHourly: 59.5, workMode: "On-site", badge: "Hardware + AI" },
  { company: "Oracle", fields: ["software-engineering", "cybersecurity", "product-management", "data-science", "finance"], countryId: "us", region: "Texas", hubCity: "Austin / Dallas, TX", postalPrefix: "75", baseHourly: 58.2, workMode: "Hybrid", badge: "Enterprise" },
  { company: "Boston Consulting Group (BCG)", fields: ["consulting", "finance", "biotech", "data-science", "marketing"], countryId: "us", region: "Massachusetts", hubCity: "Boston, MA", postalPrefix: "02", baseHourly: 63.5, workMode: "Hybrid", badge: "MBB" },
  { company: "Moderna", fields: ["biotech", "healthcare", "data-science", "software-engineering"], countryId: "us", region: "Massachusetts", hubCity: "Cambridge, MA", postalPrefix: "02", baseHourly: 59.0, workMode: "Hybrid", badge: "Biotech Hub" },
  { company: "Citadel", fields: ["finance", "software-engineering", "ai-research", "data-science"], countryId: "us", region: "Florida", hubCity: "Miami, FL", postalPrefix: "33", baseHourly: 69.5, workMode: "On-site", badge: "Quant & Finance" },
  { company: "Deloitte", fields: ["consulting", "cybersecurity", "finance", "software-engineering", "law", "healthcare"], countryId: "us", region: "Illinois", hubCity: "Chicago, IL", postalPrefix: "60", baseHourly: 58.5, workMode: "Hybrid", badge: "Big 4" },
  { company: "CrowdStrike", fields: ["cybersecurity", "software-engineering", "ai-research", "data-science"], countryId: "us", region: "Virginia", hubCity: "Arlington / Tysons, VA", postalPrefix: "22", baseHourly: 60.0, workMode: "Hybrid / Remote", badge: "Cyber Leader" },
  { company: "Lockheed Martin", fields: ["mechanical", "electrical", "cybersecurity", "software-engineering"], countryId: "us", region: "Maryland", hubCity: "Bethesda, MD", postalPrefix: "20", baseHourly: 58.0, workMode: "Hybrid", badge: "Aerospace" },
  { company: "Kirkland & Ellis", fields: ["law", "finance", "consulting"], countryId: "us", region: "District of Columbia", hubCity: "Washington, DC", postalPrefix: "20", baseHourly: 62.5, workMode: "Hybrid", badge: "AmLaw #1" },
  { company: "Salesforce", fields: ["software-engineering", "product-management", "marketing", "design", "media"], countryId: "us", region: "Georgia", hubCity: "Atlanta, GA", postalPrefix: "30", baseHourly: 58.4, workMode: "Hybrid", badge: "Fortune 500" },
  { company: "Cisco Systems", fields: ["software-engineering", "cybersecurity", "electrical", "product-management"], countryId: "us", region: "North Carolina", hubCity: "Research Triangle, NC", postalPrefix: "27", baseHourly: 57.8, workMode: "Hybrid", badge: "Tech Campus" },

  // Canada
  { company: "Shopify", fields: ["software-engineering", "product-management", "design", "data-science", "marketing"], countryId: "ca", region: "Ontario", hubCity: "Toronto / Ottawa, ON", postalPrefix: "M", baseHourly: 59.0, workMode: "Hybrid / Remote", badge: "Canada Tech" },
  { company: "RBC Capital Markets", fields: ["finance", "consulting", "data-science", "software-engineering", "law"], countryId: "ca", region: "Ontario", hubCity: "Downtown Toronto, ON", postalPrefix: "M", baseHourly: 58.5, workMode: "Hybrid", badge: "Bay Street" },
  { company: "Cohere", fields: ["ai-research", "software-engineering", "data-science", "product-management"], countryId: "ca", region: "Ontario", hubCity: "Toronto, ON", postalPrefix: "M", baseHourly: 62.0, workMode: "Hybrid", badge: "AI Frontier" },
  { company: "Amazon Vancouver", fields: ["software-engineering", "data-science", "cybersecurity", "design", "product-management"], countryId: "ca", region: "British Columbia", hubCity: "Vancouver, BC", postalPrefix: "V", baseHourly: 58.8, workMode: "Hybrid", badge: "West Coast Hub" },
  { company: "Microsoft Montreal", fields: ["ai-research", "software-engineering", "data-science", "cybersecurity"], countryId: "ca", region: "Quebec", hubCity: "Montreal, QC", postalPrefix: "H", baseHourly: 58.2, workMode: "Hybrid", badge: "AI Research" },
  { company: "Deloitte Canada", fields: ["consulting", "finance", "cybersecurity", "healthcare", "law", "marketing"], countryId: "ca", region: "Alberta", hubCity: "Calgary, AB", postalPrefix: "T", baseHourly: 57.6, workMode: "Hybrid", badge: "Big 4" },

  // Australia
  { company: "Atlassian", fields: ["software-engineering", "product-management", "design", "data-science", "cybersecurity"], countryId: "au", region: "New South Wales", hubCity: "Sydney CBD, NSW", postalPrefix: "2", baseHourly: 61.5, workMode: "Hybrid / Remote", badge: "ASX Tech Icon" },
  { company: "Canva", fields: ["software-engineering", "design", "product-management", "ai-research", "marketing", "media"], countryId: "au", region: "New South Wales", hubCity: "Surry Hills, Sydney, NSW", postalPrefix: "2", baseHourly: 60.0, workMode: "Hybrid", badge: "Global Design" },
  { company: "Macquarie Group", fields: ["finance", "consulting", "data-science", "law", "software-engineering"], countryId: "au", region: "New South Wales", hubCity: "Sydney, NSW", postalPrefix: "2", baseHourly: 62.5, workMode: "Hybrid", badge: "Investment Bank" },
  { company: "Google Melbourne", fields: ["software-engineering", "ai-research", "data-science", "marketing"], countryId: "au", region: "Victoria", hubCity: "Melbourne CBD, VIC", postalPrefix: "3", baseHourly: 60.5, workMode: "Hybrid", badge: "Top Tech Hub" },
  { company: "CSL Behring", fields: ["biotech", "healthcare", "mechanical", "electrical", "data-science"], countryId: "au", region: "Victoria", hubCity: "Parkville, Melbourne, VIC", postalPrefix: "3", baseHourly: 58.4, workMode: "Hybrid", badge: "Biotech Leader" },
  { company: "BHP / Rio Tinto Digital", fields: ["mechanical", "electrical", "data-science", "cybersecurity", "consulting"], countryId: "au", region: "Western Australia", hubCity: "Perth, WA", postalPrefix: "6", baseHourly: 59.0, workMode: "Hybrid", badge: "Engineering" },
  { company: "PwC Australia", fields: ["consulting", "finance", "law", "cybersecurity", "marketing"], countryId: "au", region: "Queensland", hubCity: "Brisbane, QLD", postalPrefix: "4", baseHourly: 57.6, workMode: "Hybrid", badge: "Big 4" },

  // United Kingdom
  { company: "Google DeepMind", fields: ["ai-research", "software-engineering", "data-science", "product-management"], countryId: "uk", region: "Greater London", hubCity: "King's Cross, London", postalPrefix: "N", baseHourly: 66.5, workMode: "Hybrid", badge: "AI Frontier" },
  { company: "Revolut", fields: ["software-engineering", "finance", "product-management", "design", "cybersecurity", "data-science"], countryId: "uk", region: "Greater London", hubCity: "Canary Wharf, London", postalPrefix: "E", baseHourly: 61.0, workMode: "Hybrid", badge: "Fintech Scale" },
  { company: "Barclays Investment Bank", fields: ["finance", "consulting", "software-engineering", "law", "cybersecurity"], countryId: "uk", region: "Greater London", hubCity: "Canary Wharf, London", postalPrefix: "E", baseHourly: 62.0, workMode: "Hybrid", badge: "City of London" },
  { company: "AstraZeneca", fields: ["biotech", "healthcare", "data-science", "ai-research"], countryId: "uk", region: "East of England (Cambridge)", hubCity: "Cambridge Biomedical Campus", postalPrefix: "CB", baseHourly: 59.5, workMode: "Hybrid", badge: "Life Sciences" },
  { company: "ARM Holdings", fields: ["electrical", "software-engineering", "mechanical", "ai-research"], countryId: "uk", region: "East of England (Cambridge)", hubCity: "Cambridge, UK", postalPrefix: "CB", baseHourly: 61.5, workMode: "Hybrid", badge: "Semiconductors" },
  { company: "BBC & Sky Digital", fields: ["media", "marketing", "design", "software-engineering", "product-management"], countryId: "uk", region: "North West England (Manchester)", hubCity: "MediaCityUK, Manchester", postalPrefix: "M", baseHourly: 57.8, workMode: "Hybrid", badge: "Media + Tech" },
  { company: "JP Morgan Tech Centre", fields: ["software-engineering", "finance", "cybersecurity", "data-science"], countryId: "uk", region: "Scotland (Edinburgh / Glasgow)", hubCity: "Glasgow / Edinburgh", postalPrefix: "G", baseHourly: 58.6, workMode: "Hybrid", badge: "Tech Hub" },
  { company: "Clifford Chance", fields: ["law", "finance", "consulting"], countryId: "uk", region: "Greater London", hubCity: "Canary Wharf, London", postalPrefix: "E", baseHourly: 63.0, workMode: "Hybrid", badge: "Magic Circle" },
];

const ROLE_TITLE_BY_FIELD: Record<string, string> = {
  "software-engineering": "Software Engineering Intern",
  "data-science": "Data Science & Analytics Intern",
  "ai-research": "AI / Machine Learning Intern",
  cybersecurity: "Cybersecurity Engineering Intern",
  "product-management": "Product Management Intern",
  finance: "Investment & Finance Analyst Intern",
  marketing: "Growth & Digital Marketing Intern",
  design: "Product & UI/UX Design Intern",
  biotech: "Biotech & R&D Associate Intern",
  law: "Legal & Corporate Advisory Intern",
  consulting: "Strategy & Management Consulting Intern",
  healthcare: "Healthcare Operations Intern",
  media: "Media & Brand Strategy Intern",
  mechanical: "Mechanical Systems Engineering Intern",
  electrical: "Electrical & Hardware Engineering Intern",
};

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function estimateDistance(
  zip: string,
  region: string,
  hub: CompanyHub,
): number {
  const cleanZip = zip.trim().toUpperCase().replace(/\s+/g, "");
  const sameRegion = hub.region.toLowerCase() === region.trim().toLowerCase();
  const h = deterministicHash(`${cleanZip}|${region}|${hub.company}`);

  if (cleanZip && cleanZip.startsWith(hub.postalPrefix)) {
    return 2 + (h % 9); // 2–10 mi/km (right in metro postal prefix)
  }
  if (sameRegion) {
    return 6 + (h % 19); // 6–24 mi/km (same state/province/region)
  }
  if (cleanZip.length >= 2) {
    const firstDigitDiff = Math.abs(
      (cleanZip.charCodeAt(0) || 48) - (hub.postalPrefix.charCodeAt(0) || 48),
    );
    return Math.min(85, 18 + firstDigitDiff * 7 + (h % 17));
  }
  return 14 + (h % 28);
}

/**
 * Auto-search closest top internship hosts near the customer's country, state/region, and ZIP/postcode.
 * Always computes hourly rate (floor $57.60/hr) and 4-week total pay @ 8 hours/day (160 hours).
 */
export function findClosestInternshipHosts(input: {
  countryId: SupportedCountryId;
  region: string;
  postalCode: string;
  fieldId: string;
}): HostPlacementMatch[] {
  const country =
    SUPPORTED_INTERNSHIP_COUNTRIES.find((c) => c.id === input.countryId) ||
    SUPPORTED_INTERNSHIP_COUNTRIES[0]!;
  const fieldId = input.fieldId || "software-engineering";
  const roleTitle = ROLE_TITLE_BY_FIELD[fieldId] || "Specialist Intern";

  const countryHubs = COMPANY_HUBS.filter((h) => h.countryId === country.id);

  // Score each host by exact field match + region/postal proximity
  const scored = countryHubs.map((hub) => {
    const exactField = hub.fields.includes(fieldId);
    const sameRegion =
      hub.region.toLowerCase() === input.region.trim().toLowerCase();
    const cleanZip = input.postalCode.trim().toUpperCase();
    const prefixHit =
      Boolean(cleanZip) && cleanZip.startsWith(hub.postalPrefix);

    const distanceValue = estimateDistance(input.postalCode, input.region, hub);
    const h = deterministicHash(`${cleanZip}|${fieldId}|${hub.company}`);
    const variance = ((h % 11) - 4) * 0.45; // small realistic market spread
    const hourlyUsd = Math.max(
      57.6,
      Number(((hub.baseHourly + variance) * country.wageMultiplier).toFixed(2)),
    );

    const dailyHours = 8;
    const weeks = 4;
    const fourWeekTotalUsd = Math.round(hourlyUsd * dailyHours * 5 * weeks); // 160 hrs
    const eightWeekTotalUsd = Math.round(hourlyUsd * dailyHours * 5 * 8); // 320 hrs

    let score = 70;
    if (exactField) score += 18;
    if (sameRegion) score += 8;
    if (prefixHit) score += 4;
    const matchScore = Math.min(99, score - Math.min(6, Math.floor(distanceValue / 25)));

    return {
      hub,
      exactField,
      sameRegion,
      distanceValue,
      hourlyUsd,
      dailyHours,
      weeks,
      fourWeekTotalUsd,
      eightWeekTotalUsd,
      matchScore,
    };
  });

  scored.sort((a, b) => {
    if (a.exactField !== b.exactField) return a.exactField ? -1 : 1;
    if (a.sameRegion !== b.sameRegion) return a.sameRegion ? -1 : 1;
    return a.distanceValue - b.distanceValue;
  });

  const top = scored.slice(0, 5);
  return top.map((item, idx) => ({
    id: `${country.id}-${item.hub.company.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}`,
    company: item.hub.company,
    hubCity:
      !item.sameRegion && input.region
        ? `${input.region} Partner Office (${item.hub.hubCity} HQ)`
        : item.hub.hubCity,
    region: item.sameRegion ? item.hub.region : input.region || item.hub.region,
    countryId: country.id,
    roleTitle,
    workMode: !item.sameRegion ? "Hybrid / Remote" : item.hub.workMode,
    distanceValue: item.distanceValue,
    distanceUnit: country.distanceUnit,
    hourlyUsd: item.hourlyUsd,
    dailyHours: item.dailyHours,
    weeks: item.weeks,
    fourWeekTotalUsd: item.fourWeekTotalUsd,
    eightWeekTotalUsd: item.eightWeekTotalUsd,
    matchScore: item.matchScore,
    badge: item.hub.badge,
  }));
}
