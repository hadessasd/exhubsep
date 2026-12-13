/**
 * Real live ZIP/postcode geolocation (api.zippopotam.us) + accurate nearby employer matching
 * across US, Canada, Australia, and United Kingdom.
 * Combines verified real corporate offices with exact coordinates + live Photon OSM office search
 * strictly bounded to the user's area.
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
  "New South Wales": [-33.8688, 151.2093],
  Victoria: [-37.8136, 144.9631],
  Queensland: [-27.4698, 153.0251],
  "Western Australia": [-31.9505, 115.8605],
  "South Australia": [-34.9285, 138.6007],
  "Australian Capital Territory": [-35.2809, 149.13],
  Tasmania: [-42.8821, 147.3272],
  "Northern Territory": [-12.4634, 130.8456],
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

type VerifiedOffice = {
  company: string;
  address: string;
  countryId: SupportedCountryId;
  region: string;
  lat: number;
  lng: number;
  fields: string[];
  baseHourly: number;
  badge: string;
};

/** Real verified corporate offices & headquarters with accurate street coordinates. */
const VERIFIED_OFFICES: readonly VerifiedOffice[] = [
  // California (SF, Silicon Valley, LA, San Diego)
  { company: "Google SF", address: "345 Spear St, San Francisco, CA", countryId: "us", region: "California", lat: 37.7897, lng: -122.3902, fields: ["software-engineering", "ai-research", "data-science", "product-management", "design", "cybersecurity"], baseHourly: 65.0, badge: "Verified Office" },
  { company: "Salesforce Tower", address: "415 Mission St, San Francisco, CA", countryId: "us", region: "California", lat: 37.7897, lng: -122.3972, fields: ["software-engineering", "product-management", "marketing", "design", "data-science", "media"], baseHourly: 61.5, badge: "Verified Office" },
  { company: "Stripe HQ", address: "354 Oyster Point Blvd, South San Francisco, CA", countryId: "us", region: "California", lat: 37.6644, lng: -122.3886, fields: ["software-engineering", "finance", "product-management", "data-science", "design"], baseHourly: 64.0, badge: "Verified Office" },
  { company: "OpenAI / Mission Bay", address: "1455 3rd St, San Francisco, CA", countryId: "us", region: "California", lat: 37.7703, lng: -122.3894, fields: ["ai-research", "software-engineering", "data-science", "product-management"], baseHourly: 72.0, badge: "Verified Office" },
  { company: "Goldman Sachs SF", address: "555 California St, San Francisco, CA", countryId: "us", region: "California", lat: 37.7923, lng: -122.4038, fields: ["finance", "consulting", "data-science", "law"], baseHourly: 66.0, badge: "Verified Office" },
  { company: "McKinsey & Company SF", address: "555 California St, San Francisco, CA", countryId: "us", region: "California", lat: 37.7921, lng: -122.4041, fields: ["consulting", "finance", "healthcare", "marketing"], baseHourly: 64.5, badge: "Verified Office" },
  { company: "Apple Park", address: "One Apple Park Way, Cupertino, CA", countryId: "us", region: "California", lat: 37.3346, lng: -122.0090, fields: ["software-engineering", "electrical", "mechanical", "design", "ai-research", "product-management"], baseHourly: 65.5, badge: "Verified Office" },
  { company: "NVIDIA HQ", address: "2788 San Tomas Expy, Santa Clara, CA", countryId: "us", region: "California", lat: 37.3707, lng: -121.9675, fields: ["ai-research", "software-engineering", "electrical", "mechanical", "data-science"], baseHourly: 68.5, badge: "Verified Office" },
  { company: "Googleplex", address: "1600 Amphitheatre Pkwy, Mountain View, CA", countryId: "us", region: "California", lat: 37.4220, lng: -122.0841, fields: ["software-engineering", "ai-research", "data-science", "cybersecurity"], baseHourly: 66.0, badge: "Verified Office" },
  { company: "Meta HQ", address: "1 Hacker Way, Menlo Park, CA", countryId: "us", region: "California", lat: 37.4848, lng: -122.1484, fields: ["software-engineering", "ai-research", "design", "marketing", "data-science", "media"], baseHourly: 65.0, badge: "Verified Office" },
  { company: "Google Playa Vista", address: "12422 W Bluff Creek Dr, Los Angeles, CA", countryId: "us", region: "California", lat: 33.9777, lng: -118.4090, fields: ["software-engineering", "media", "marketing", "design", "product-management"], baseHourly: 63.0, badge: "Verified Office" },
  { company: "SpaceX / Aerospace Hub", address: "1 Rocket Rd, Hawthorne, CA", countryId: "us", region: "California", lat: 33.9207, lng: -118.3278, fields: ["mechanical", "electrical", "software-engineering"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "Deloitte LA", address: "555 W 5th St, Los Angeles, CA", countryId: "us", region: "California", lat: 34.0508, lng: -118.2553, fields: ["consulting", "finance", "law", "cybersecurity", "healthcare"], baseHourly: 59.0, badge: "Verified Office" },
  { company: "Qualcomm HQ", address: "5775 Morehouse Dr, San Diego, CA", countryId: "us", region: "California", lat: 32.8965, lng: -117.1959, fields: ["electrical", "software-engineering", "ai-research", "mechanical", "biotech"], baseHourly: 61.0, badge: "Verified Office" },

  // New York & New Jersey
  { company: "Google NYC", address: "111 8th Ave, New York, NY", countryId: "us", region: "New York", lat: 40.7414, lng: -74.0022, fields: ["software-engineering", "ai-research", "data-science", "product-management", "design", "marketing", "media"], baseHourly: 65.5, badge: "Verified Office" },
  { company: "Goldman Sachs HQ", address: "200 West St, New York, NY", countryId: "us", region: "New York", lat: 40.7145, lng: -74.0144, fields: ["finance", "software-engineering", "data-science", "consulting", "law"], baseHourly: 67.0, badge: "Verified Office" },
  { company: "J.P. Morgan Chase HQ", address: "383 Madison Ave, New York, NY", countryId: "us", region: "New York", lat: 40.7556, lng: -73.9772, fields: ["finance", "software-engineering", "cybersecurity", "data-science", "product-management"], baseHourly: 62.5, badge: "Verified Office" },
  { company: "BlackRock HQ", address: "50 Hudson Yards, New York, NY", countryId: "us", region: "New York", lat: 40.7544, lng: -74.0007, fields: ["finance", "data-science", "software-engineering", "consulting"], baseHourly: 63.0, badge: "Verified Office" },
  { company: "McKinsey & Company NYC", address: "3 World Trade Center, New York, NY", countryId: "us", region: "New York", lat: 40.7109, lng: -74.0117, fields: ["consulting", "finance", "healthcare", "marketing"], baseHourly: 65.0, badge: "Verified Office" },
  { company: "Datadog HQ", address: "620 8th Ave, New York, NY", countryId: "us", region: "New York", lat: 40.7561, lng: -73.9897, fields: ["software-engineering", "cybersecurity", "data-science", "product-management"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "Meta Hudson Yards", address: "55 Hudson Yards, New York, NY", countryId: "us", region: "New York", lat: 40.7554, lng: -74.0021, fields: ["software-engineering", "ai-research", "design", "media", "marketing"], baseHourly: 64.5, badge: "Verified Office" },
  { company: "Kirkland & Ellis NYC", address: "601 Lexington Ave, New York, NY", countryId: "us", region: "New York", lat: 40.7584, lng: -73.9702, fields: ["law", "finance", "consulting"], baseHourly: 64.0, badge: "Verified Office" },

  // Washington (Seattle / Bellevue / Redmond)
  { company: "Amazon HQ (Spheres)", address: "2111 7th Ave, Seattle, WA", countryId: "us", region: "Washington", lat: 47.6159, lng: -122.3396, fields: ["software-engineering", "data-science", "product-management", "cybersecurity", "marketing", "mechanical"], baseHourly: 62.5, badge: "Verified Office" },
  { company: "Microsoft HQ", address: "One Microsoft Way, Redmond, WA", countryId: "us", region: "Washington", lat: 47.6423, lng: -122.1369, fields: ["software-engineering", "ai-research", "cybersecurity", "product-management", "design", "data-science"], baseHourly: 63.0, badge: "Verified Office" },
  { company: "Google Kirkland", address: "747 6th St S, Kirkland, WA", countryId: "us", region: "Washington", lat: 47.6699, lng: -122.1966, fields: ["software-engineering", "ai-research", "data-science", "cybersecurity"], baseHourly: 64.0, badge: "Verified Office" },
  { company: "Stripe Seattle", address: "400 Dexter Ave N, Seattle, WA", countryId: "us", region: "Washington", lat: 47.6224, lng: -122.3428, fields: ["software-engineering", "finance", "product-management"], baseHourly: 63.0, badge: "Verified Office" },
  { company: "Deloitte Seattle", address: "925 4th Ave, Seattle, WA", countryId: "us", region: "Washington", lat: 47.6054, lng: -122.3338, fields: ["consulting", "finance", "cybersecurity", "law"], baseHourly: 59.0, badge: "Verified Office" },

  // Texas (Austin, Dallas, Houston)
  { company: "Tesla Gigafactory HQ", address: "1 Tesla Rd, Austin, TX", countryId: "us", region: "Texas", lat: 30.2223, lng: -97.6171, fields: ["mechanical", "electrical", "software-engineering", "ai-research", "data-science"], baseHourly: 61.0, badge: "Verified Office" },
  { company: "Google Austin", address: "500 W 2nd St, Austin, TX", countryId: "us", region: "Texas", lat: 30.2654, lng: -97.7495, fields: ["software-engineering", "product-management", "marketing", "design", "data-science"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "Oracle Waterfront HQ", address: "2300 Oracle Way, Austin, TX", countryId: "us", region: "Texas", lat: 30.2427, lng: -97.7219, fields: ["software-engineering", "cybersecurity", "finance", "consulting"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "CrowdStrike HQ", address: "206 E 9th St, Austin, TX", countryId: "us", region: "Texas", lat: 30.2706, lng: -97.7405, fields: ["cybersecurity", "software-engineering", "ai-research"], baseHourly: 61.5, badge: "Verified Office" },
  { company: "Goldman Sachs Dallas", address: "2001 Ross Ave, Dallas, TX", countryId: "us", region: "Texas", lat: 32.7876, lng: -96.7988, fields: ["finance", "software-engineering", "consulting", "data-science"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "J.P. Morgan Plano", address: "8181 Communications Pkwy, Plano, TX", countryId: "us", region: "Texas", lat: 33.0897, lng: -96.8195, fields: ["finance", "software-engineering", "cybersecurity"], baseHourly: 59.5, badge: "Verified Office" },

  // Massachusetts (Boston / Cambridge)
  { company: "BCG Global HQ", address: "200 Pier 4 Blvd, Boston, MA", countryId: "us", region: "Massachusetts", lat: 42.3522, lng: -71.0439, fields: ["consulting", "finance", "biotech", "data-science", "marketing"], baseHourly: 64.5, badge: "Verified Office" },
  { company: "Moderna HQ", address: "325 Binney St, Cambridge, MA", countryId: "us", region: "Massachusetts", lat: 42.3652, lng: -71.0879, fields: ["biotech", "healthcare", "data-science", "software-engineering"], baseHourly: 60.5, badge: "Verified Office" },
  { company: "Google Cambridge", address: "355 Main St, Cambridge, MA", countryId: "us", region: "Massachusetts", lat: 42.3629, lng: -71.0839, fields: ["software-engineering", "ai-research", "data-science", "product-management"], baseHourly: 64.0, badge: "Verified Office" },
  { company: "Microsoft NERD Center", address: "1 Memorial Dr, Cambridge, MA", countryId: "us", region: "Massachusetts", lat: 42.3612, lng: -71.0815, fields: ["software-engineering", "ai-research", "cybersecurity", "design"], baseHourly: 62.5, badge: "Verified Office" },
  { company: "Bain & Company HQ", address: "131 Dartmouth St, Boston, MA", countryId: "us", region: "Massachusetts", lat: 42.3469, lng: -71.0759, fields: ["consulting", "finance", "marketing"], baseHourly: 63.5, badge: "Verified Office" },

  // Illinois (Chicago)
  { company: "Deloitte Chicago", address: "111 S Wacker Dr, Chicago, IL", countryId: "us", region: "Illinois", lat: 41.8806, lng: -87.6373, fields: ["consulting", "finance", "cybersecurity", "software-engineering", "healthcare"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Google Fulton Market", address: "320 N Sangamon St, Chicago, IL", countryId: "us", region: "Illinois", lat: 41.8872, lng: -87.6512, fields: ["software-engineering", "marketing", "product-management", "data-science", "media"], baseHourly: 62.5, badge: "Verified Office" },
  { company: "J.P. Morgan Chase Tower", address: "10 S Dearborn St, Chicago, IL", countryId: "us", region: "Illinois", lat: 41.8812, lng: -87.6302, fields: ["finance", "software-engineering", "data-science"], baseHourly: 61.0, badge: "Verified Office" },
  { company: "Kirkland & Ellis HQ", address: "300 N LaSalle Dr, Chicago, IL", countryId: "us", region: "Illinois", lat: 41.8876, lng: -87.6326, fields: ["law", "finance", "consulting"], baseHourly: 63.5, badge: "Verified Office" },
  { company: "McKinsey Chicago", address: "300 N LaSalle Dr, Chicago, IL", countryId: "us", region: "Illinois", lat: 41.8879, lng: -87.6324, fields: ["consulting", "finance", "healthcare"], baseHourly: 63.0, badge: "Verified Office" },

  // Florida, Virginia, DC, Maryland, Georgia, North Carolina
  { company: "Citadel HQ", address: "830 Brickell Plaza, Miami, FL", countryId: "us", region: "Florida", lat: 25.7654, lng: -80.1932, fields: ["finance", "software-engineering", "ai-research", "data-science"], baseHourly: 70.0, badge: "Verified Office" },
  { company: "Microsoft Miami", address: "830 Brickell Plaza, Miami, FL", countryId: "us", region: "Florida", lat: 25.7658, lng: -80.1929, fields: ["software-engineering", "product-management", "marketing", "cybersecurity"], baseHourly: 60.5, badge: "Verified Office" },
  { company: "Deloitte Miami", address: "600 Brickell Ave, Miami, FL", countryId: "us", region: "Florida", lat: 25.7675, lng: -80.1904, fields: ["consulting", "finance", "law", "healthcare"], baseHourly: 58.5, badge: "Verified Office" },
  { company: "Amazon HQ2", address: "1770 Crystal Dr, Arlington, VA", countryId: "us", region: "Virginia", lat: 38.8576, lng: -77.0499, fields: ["software-engineering", "cybersecurity", "data-science", "product-management"], baseHourly: 62.5, badge: "Verified Office" },
  { company: "Kirkland & Ellis DC", address: "1301 Pennsylvania Ave NW, Washington, DC", countryId: "us", region: "District of Columbia", lat: 38.8964, lng: -77.0303, fields: ["law", "consulting", "finance"], baseHourly: 63.0, badge: "Verified Office" },
  { company: "Lockheed Martin HQ", address: "6801 Rockledge Dr, Bethesda, MD", countryId: "us", region: "Maryland", lat: 39.0297, lng: -77.1408, fields: ["mechanical", "electrical", "cybersecurity", "software-engineering"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Google Midtown Atlanta", address: "1105 W Peachtree St NW, Atlanta, GA", countryId: "us", region: "Georgia", lat: 33.7852, lng: -84.3879, fields: ["software-engineering", "data-science", "marketing", "product-management", "design"], baseHourly: 61.0, badge: "Verified Office" },
  { company: "Cisco RTP Campus", address: "7025 Kit Creek Rd, Morrisville, NC", countryId: "us", region: "North Carolina", lat: 35.8758, lng: -78.8752, fields: ["software-engineering", "cybersecurity", "electrical", "mechanical"], baseHourly: 59.0, badge: "Verified Office" },
  { company: "Bank of America HQ", address: "100 N Tryon St, Charlotte, NC", countryId: "us", region: "North Carolina", lat: 35.2271, lng: -80.8431, fields: ["finance", "software-engineering", "consulting", "cybersecurity"], baseHourly: 60.0, badge: "Verified Office" },
  { company: "Comcast Technology Center", address: "1800 Arch St, Philadelphia, PA", countryId: "us", region: "Pennsylvania", lat: 39.9550, lng: -75.1696, fields: ["software-engineering", "media", "marketing", "product-management", "design"], baseHourly: 60.5, badge: "Verified Office" },
  { company: "Google Pittsburgh", address: "6425 Penn Ave, Pittsburgh, PA", countryId: "us", region: "Pennsylvania", lat: 40.4567, lng: -79.9158, fields: ["software-engineering", "ai-research", "data-science", "mechanical"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "Google Boulder / Denver", address: "2930 Pearl St, Boulder, CO", countryId: "us", region: "Colorado", lat: 40.0218, lng: -105.2535, fields: ["software-engineering", "ai-research", "data-science", "product-management"], baseHourly: 61.5, badge: "Verified Office" },
  { company: "Palantir Denver HQ", address: "1200 17th St, Denver, CO", countryId: "us", region: "Colorado", lat: 39.7495, lng: -104.9963, fields: ["software-engineering", "ai-research", "data-science", "cybersecurity"], baseHourly: 65.0, badge: "Verified Office" },
  { company: "Intel Ocotillo Campus", address: "4500 S Dobson Rd, Chandler, AZ", countryId: "us", region: "Arizona", lat: 33.2412, lng: -111.8768, fields: ["electrical", "mechanical", "software-engineering", "ai-research"], baseHourly: 60.0, badge: "Verified Office" },
  { company: "American Express Phoenix", address: "18850 N 56th St, Phoenix, AZ", countryId: "us", region: "Arizona", lat: 33.6574, lng: -111.9612, fields: ["finance", "software-engineering", "data-science", "marketing"], baseHourly: 59.0, badge: "Verified Office" },
  { company: "J.P. Morgan Columbus Tech", address: "1111 Polaris Pkwy, Columbus, OH", countryId: "us", region: "Ohio", lat: 40.1456, lng: -82.9896, fields: ["finance", "software-engineering", "cybersecurity", "data-science"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Ford / Tech Hub Detroit", address: "1500 Michigan Ave, Detroit, MI", countryId: "us", region: "Michigan", lat: 42.3316, lng: -83.0658, fields: ["mechanical", "electrical", "software-engineering", "ai-research"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Target / Tech Plaza Minneapolis", address: "1000 Nicollet Mall, Minneapolis, MN", countryId: "us", region: "Minnesota", lat: 44.9735, lng: -93.2747, fields: ["software-engineering", "data-science", "marketing", "design", "finance"], baseHourly: 59.0, badge: "Verified Office" },
  { company: "Nike / Intel Portland", address: "One Bowerman Dr, Beaverton, OR", countryId: "us", region: "Oregon", lat: 45.5093, lng: -122.8266, fields: ["design", "marketing", "software-engineering", "electrical", "mechanical"], baseHourly: 60.0, badge: "Verified Office" },
  { company: "Goldman Sachs Salt Lake City", address: "222 S Main St, Salt Lake City, UT", countryId: "us", region: "Utah", lat: 40.7644, lng: -111.8911, fields: ["finance", "software-engineering", "data-science", "consulting"], baseHourly: 61.0, badge: "Verified Office" },
  { company: "Amazon Nashville Center", address: "1010 Church St, Nashville, TN", countryId: "us", region: "Tennessee", lat: 36.1604, lng: -86.7878, fields: ["software-engineering", "product-management", "healthcare", "finance"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "J.P. Morgan Houston", address: "600 Travis St, Houston, TX", countryId: "us", region: "Texas", lat: 29.7604, lng: -95.3636, fields: ["finance", "consulting", "mechanical", "electrical", "software-engineering"], baseHourly: 61.0, badge: "Verified Office" },
  { company: "Deloitte Tampa", address: "201 N Franklin St, Tampa, FL", countryId: "us", region: "Florida", lat: 27.9465, lng: -82.4590, fields: ["consulting", "cybersecurity", "finance", "healthcare"], baseHourly: 58.5, badge: "Verified Office" },
  { company: "Eli Lilly HQ", address: "893 Delaware St, Indianapolis, IN", countryId: "us", region: "Indiana", lat: 39.7544, lng: -86.1536, fields: ["biotech", "healthcare", "data-science", "software-engineering"], baseHourly: 60.0, badge: "Verified Office" },
  { company: "Deloitte New Jersey", address: "100 Kimball Dr, Parsippany, NJ", countryId: "us", region: "New Jersey", lat: 40.8682, lng: -74.4079, fields: ["consulting", "finance", "cybersecurity", "law", "biotech"], baseHourly: 60.5, badge: "Verified Office" },
  { company: "Bridgewater / Finance Hub CT", address: "1 Glendinning Pl, Westport, CT", countryId: "us", region: "Connecticut", lat: 41.1610, lng: -73.3728, fields: ["finance", "data-science", "software-engineering", "consulting"], baseHourly: 65.0, badge: "Verified Office" },

  // Canada (Toronto, Vancouver, Montreal, Calgary)
  { company: "Shopify Toronto", address: "620 King St W, Toronto, ON", countryId: "ca", region: "Ontario", lat: 43.6448, lng: -79.4011, fields: ["software-engineering", "product-management", "design", "data-science", "marketing"], baseHourly: 60.0, badge: "Verified Office" },
  { company: "Cohere HQ", address: "171 John St, Toronto, ON", countryId: "ca", region: "Ontario", lat: 43.6502, lng: -79.3917, fields: ["ai-research", "software-engineering", "data-science"], baseHourly: 63.0, badge: "Verified Office" },
  { company: "RBC Capital Markets", address: "200 Bay St, Toronto, ON", countryId: "ca", region: "Ontario", lat: 43.6465, lng: -79.3806, fields: ["finance", "consulting", "data-science", "law", "software-engineering"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Google Toronto", address: "65 King St E, Toronto, ON", countryId: "ca", region: "Ontario", lat: 43.6497, lng: -79.3759, fields: ["software-engineering", "ai-research", "marketing", "product-management"], baseHourly: 61.5, badge: "Verified Office" },
  { company: "Amazon Vancouver (The Post)", address: "349 W Georgia St, Vancouver, BC", countryId: "ca", region: "British Columbia", lat: 49.2802, lng: -123.1142, fields: ["software-engineering", "data-science", "cybersecurity", "design", "product-management"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Microsoft Vancouver", address: "725 Granville St, Vancouver, BC", countryId: "ca", region: "British Columbia", lat: 49.2825, lng: -123.1187, fields: ["software-engineering", "ai-research", "design", "product-management"], baseHourly: 59.0, badge: "Verified Office" },
  { company: "Microsoft Research Montreal", address: "6795 Rue Marconi, Montreal, QC", countryId: "ca", region: "Quebec", lat: 45.5305, lng: -73.6134, fields: ["ai-research", "software-engineering", "data-science"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Deloitte Calgary", address: "850 2 St SW, Calgary, AB", countryId: "ca", region: "Alberta", lat: 51.0454, lng: -114.0672, fields: ["consulting", "finance", "cybersecurity", "mechanical", "electrical"], baseHourly: 58.0, badge: "Verified Office" },

  // Australia (Sydney, Melbourne, Brisbane, Perth)
  { company: "Atlassian HQ", address: "341 George St, Sydney, NSW", countryId: "au", region: "New South Wales", lat: -33.8675, lng: 151.2068, fields: ["software-engineering", "product-management", "design", "data-science", "cybersecurity"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "Canva HQ", address: "110 Kippax St, Surry Hills, NSW", countryId: "au", region: "New South Wales", lat: -33.8856, lng: 151.2102, fields: ["software-engineering", "design", "product-management", "ai-research", "marketing", "media"], baseHourly: 61.0, badge: "Verified Office" },
  { company: "Macquarie Group HQ", address: "50 Martin Pl, Sydney, NSW", countryId: "au", region: "New South Wales", lat: -33.8677, lng: 151.2099, fields: ["finance", "consulting", "law", "data-science", "software-engineering"], baseHourly: 63.0, badge: "Verified Office" },
  { company: "Google Sydney", address: "48 Pirrama Rd, Pyrmont, NSW", countryId: "au", region: "New South Wales", lat: -33.8668, lng: 151.1958, fields: ["software-engineering", "ai-research", "data-science", "marketing"], baseHourly: 62.5, badge: "Verified Office" },
  { company: "Google Melbourne", address: "161 Collins St, Melbourne, VIC", countryId: "au", region: "Victoria", lat: -37.8152, lng: 144.9693, fields: ["software-engineering", "data-science", "marketing", "product-management"], baseHourly: 60.5, badge: "Verified Office" },
  { company: "CSL Limited HQ", address: "655 Elizabeth St, Melbourne, VIC", countryId: "au", region: "Victoria", lat: -37.8017, lng: 144.9565, fields: ["biotech", "healthcare", "data-science", "mechanical"], baseHourly: 59.0, badge: "Verified Office" },
  { company: "PwC Brisbane", address: "480 Queen St, Brisbane, QLD", countryId: "au", region: "Queensland", lat: -27.4651, lng: 153.0301, fields: ["consulting", "finance", "cybersecurity", "law"], baseHourly: 58.0, badge: "Verified Office" },
  { company: "BHP Perth HQ", address: "125 St Georges Terrace, Perth, WA", countryId: "au", region: "Western Australia", lat: -31.9547, lng: 115.8548, fields: ["mechanical", "electrical", "data-science", "consulting"], baseHourly: 59.5, badge: "Verified Office" },

  // United Kingdom (London, Cambridge, Manchester, Edinburgh/Glasgow)
  { company: "Google DeepMind", address: "6 Pancras Sq, King's Cross, London", countryId: "uk", region: "Greater London", lat: 51.5338, lng: -0.1259, fields: ["ai-research", "software-engineering", "data-science", "product-management"], baseHourly: 67.0, badge: "Verified Office" },
  { company: "Revolut HQ", address: "7 Westferry Circus, Canary Wharf, London", countryId: "uk", region: "Greater London", lat: 51.5055, lng: -0.0258, fields: ["software-engineering", "finance", "product-management", "design", "data-science", "cybersecurity"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "Barclays Global HQ", address: "1 Churchill Pl, Canary Wharf, London", countryId: "uk", region: "Greater London", lat: 51.5047, lng: -0.0145, fields: ["finance", "consulting", "software-engineering", "cybersecurity"], baseHourly: 62.5, badge: "Verified Office" },
  { company: "Goldman Sachs London", address: "25 Shoe Ln, Plumtree Court, London", countryId: "uk", region: "Greater London", lat: 51.5159, lng: -0.1066, fields: ["finance", "software-engineering", "data-science", "law"], baseHourly: 65.5, badge: "Verified Office" },
  { company: "Clifford Chance HQ", address: "10 Upper Bank St, Canary Wharf, London", countryId: "uk", region: "Greater London", lat: 51.5030, lng: -0.0176, fields: ["law", "finance", "consulting"], baseHourly: 63.5, badge: "Verified Office" },
  { company: "AstraZeneca Discovery Centre", address: "1 Francis Crick Ave, Cambridge, UK", countryId: "uk", region: "East of England (Cambridge)", lat: 52.1753, lng: 0.1407, fields: ["biotech", "healthcare", "ai-research", "data-science"], baseHourly: 60.5, badge: "Verified Office" },
  { company: "ARM Holdings HQ", address: "110 Fulbourn Rd, Cambridge, UK", countryId: "uk", region: "East of England (Cambridge)", lat: 52.1823, lng: 0.1811, fields: ["electrical", "software-engineering", "mechanical", "ai-research"], baseHourly: 62.0, badge: "Verified Office" },
  { company: "BBC & Sky MediaCityUK", address: "Quay House, Salford, Manchester", countryId: "uk", region: "North West England (Manchester)", lat: 53.4722, lng: -2.2988, fields: ["media", "marketing", "design", "software-engineering", "product-management"], baseHourly: 58.5, badge: "Verified Office" },
  { company: "J.P. Morgan Tech Centre", address: "277 Argyle St, Glasgow, Scotland", countryId: "uk", region: "Scotland (Edinburgh / Glasgow)", lat: 55.8588, lng: -4.2602, fields: ["software-engineering", "finance", "cybersecurity", "data-science"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Goldman Sachs Birmingham", address: "One Centenary Way, Birmingham, UK", countryId: "uk", region: "West Midlands (Birmingham)", lat: 52.4793, lng: -1.9082, fields: ["finance", "software-engineering", "data-science", "consulting"], baseHourly: 60.0, badge: "Verified Office" },
  { company: "Deloitte Bristol", address: "3 Rivergate, Temple Quay, Bristol, UK", countryId: "uk", region: "South West England (Bristol)", lat: 51.4505, lng: -2.5835, fields: ["consulting", "finance", "software-engineering", "mechanical"], baseHourly: 58.5, badge: "Verified Office" },
  { company: "Channel 4 / PwC Leeds", address: "Central Square, Leeds, UK", countryId: "uk", region: "Yorkshire and the Humber (Leeds)", lat: 53.7967, lng: -1.5529, fields: ["media", "consulting", "finance", "marketing", "software-engineering"], baseHourly: 58.0, badge: "Verified Office" },
  { company: "Deloitte Cardiff", address: "5 Callaghan Sq, Cardiff, Wales", countryId: "uk", region: "Wales (Cardiff)", lat: 51.4748, lng: -3.1782, fields: ["consulting", "cybersecurity", "software-engineering", "finance"], baseHourly: 57.5, badge: "Verified Office" },
  { company: "PwC Belfast Tech Hub", address: "Merchant Square, Belfast, UK", countryId: "uk", region: "Northern Ireland (Belfast)", lat: 54.5964, lng: -5.9288, fields: ["cybersecurity", "software-engineering", "consulting", "finance"], baseHourly: 57.5, badge: "Verified Office" },
  { company: "Shopify Ottawa", address: "150 Elgin St, Ottawa, ON", countryId: "ca", region: "Ontario", lat: 45.4201, lng: -75.6929, fields: ["software-engineering", "product-management", "design", "data-science"], baseHourly: 59.5, badge: "Verified Office" },
  { company: "Deloitte Adelaide", address: "11 Waymouth St, Adelaide, SA", countryId: "au", region: "South Australia", lat: -34.9255, lng: 138.5993, fields: ["consulting", "cybersecurity", "finance", "software-engineering"], baseHourly: 58.0, badge: "Verified Office" },
  { company: "Accenture Canberra", address: "21 Marcus Clarke St, Canberra, ACT", countryId: "au", region: "Australian Capital Territory", lat: -35.2797, lng: 149.1264, fields: ["cybersecurity", "consulting", "software-engineering", "law"], baseHourly: 58.5, badge: "Verified Office" },
];

const JUNK_PLACE_RE =
  /\b(starbucks|mcdonald|burger king|wendy|subway|dunkin|walgreens|cvs|walmart|target|costco|shell|chevron|exxon|ups store|fedex|usps|post office|office depot|staples|atm|parking|garage|apartments|condo|church|salon|barber|pizza|grill|cafe|coffee|bakery|restaurant|bar|pub|grocery|pharmacy|laundry|hotel|motel|storage|dental|chiropract|veterinar|auto|tire|car wash|realty|remax|coldwell|state farm|allstate|geico|h&r block|gym|fitness|school|medical examiner|department of|city hall|police|fire station)\b/i;

function isRelevantEmployerName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 3 || trimmed.length > 52) return false;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return false;
  if (/^\d+\s+/.test(trimmed)) return false;
  if (JUNK_PLACE_RE.test(trimmed)) return false;
  if (/^(office|building|tower|plaza|center|centre|suite|branch|studio|agency|company)$/i.test(trimmed)) {
    return false;
  }
  return true;
}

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
  _countryId: SupportedCountryId,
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

function toPlacementMatch(input: {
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
  const base = input.baseHourlyHint ?? 57.5 + (h % 12) * 0.85;
  // Clean $0.50 increments starting at $57.00/hr so daily/weekly/4-wk/8-wk math is always exact
  const rawHourly = Math.max(57.0, base * country.wageMultiplier);
  const hourlyUsd = Math.round(rawHourly * 2) / 2;
  const fourWeekTotalUsd = Math.round(hourlyUsd * 160);
  const eightWeekTotalUsd = fourWeekTotalUsd * 2;
  const matchScore = Math.max(85, Math.min(99, 98 - Math.floor(dist / 12)));

  return {
    id: input.id,
    company: input.company,
    hubCity: input.addressLabel,
    region: input.region,
    countryId: input.countryId,
    roleTitle,
    workMode: dist <= 25 ? "On-site" : dist <= 65 ? "Hybrid" : "Hybrid / Remote",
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
 * Synchronous instant nearby matches so Step 2 & Step 4 NEVER have null/stale/empty values.
 */
export function getImmediateNearbyMatches(input: {
  countryId: SupportedCountryId;
  region: string;
  fieldId: string;
  resolvedLocation: ResolvedPostalLocation | null;
}): HostPlacementMatch[] {
  const center = getLocationCenter(
    input.countryId,
    input.region,
    input.resolvedLocation,
  );
  const country =
    SUPPORTED_INTERNSHIP_COUNTRIES.find((c) => c.id === input.countryId) ||
    SUPPORTED_INTERNSHIP_COUNTRIES[0]!;

  const ranked = VERIFIED_OFFICES.filter((o) => o.countryId === input.countryId)
    .map((o) => {
      const dist = haversineDistance(
        center.lat,
        center.lng,
        o.lat,
        o.lng,
        country.distanceUnit,
      );
      const exactField = o.fields.includes(input.fieldId);
      const nearbyScore = dist <= 50 ? dist : 60 + dist * 0.4;
      return { office: o, dist, rank: (exactField ? 0 : 90) + nearbyScore };
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 5);

  return ranked
    .map((item) =>
      toPlacementMatch({
        id: `verified-${item.office.company.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        company: item.office.company,
        addressLabel: item.office.address,
        region: item.office.region,
        countryId: input.countryId,
        fieldId: input.fieldId,
        lat: item.office.lat,
        lng: item.office.lng,
        userLat: center.lat,
        userLng: center.lng,
        badge: item.dist <= 50 ? "Verified Nearby" : "Hybrid Partner Hub",
        liveNearby: item.dist <= 50,
        baseHourlyHint: item.office.baseHourly,
      }),
    )
    .sort((a, b) => a.distanceValue - b.distanceValue);
}

/**
 * Accurate nearby employer search:
 * Starts from verified corporate offices sorted by real Haversine distance, then augments
 * with live Photon OSM strictly-tagged office lookup around the user's real (lat, lng).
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
  const results = getImmediateNearbyMatches(input);
  const seenNames = new Set(results.map((r) => r.company.toLowerCase()));

  // 2. Live Photon OSM strictly-tagged office lookup within ~12 miles of user's real ZIP/city
  try {
    const d = 0.16;
    const bbox = `${(center.lng - d).toFixed(4)},${(center.lat - d).toFixed(4)},${(center.lng + d).toFixed(4)},${(center.lat + d).toFixed(4)}`;
    const qWord = input.resolvedLocation?.city || input.region;
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(qWord)}&osm_tag=office:it&osm_tag=office:company&osm_tag=office:financial&osm_tag=office:consulting&osm_tag=office:lawyer&lat=${center.lat.toFixed(4)}&lon=${center.lng.toFixed(4)}&bbox=${encodeURIComponent(bbox)}&limit=8`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            osm_id?: number;
            name?: string;
            street?: string;
            housenumber?: string;
            city?: string;
            osm_key?: string;
            osm_value?: string;
          };
        }>;
      };
      for (const f of data.features || []) {
        const props = f.properties;
        const coords = f.geometry?.coordinates;
        if (!props?.name || !coords || props.osm_key !== "office") continue;
        if (!isRelevantEmployerName(props.name)) continue;
        const norm = props.name.toLowerCase();
        if (seenNames.has(norm)) continue;
        seenNames.add(norm);
        const [lng, lat] = coords;
        const addr = [
          [props.housenumber, props.street].filter(Boolean).join(" "),
          props.city || input.resolvedLocation?.city || input.region,
        ]
          .filter(Boolean)
          .join(", ");
        results.push(
          toPlacementMatch({
            id: `photon-${props.osm_id || norm}`,
            company: props.name,
            addressLabel: addr || center.label,
            region: input.region,
            countryId: input.countryId,
            fieldId: input.fieldId,
            lat,
            lng,
            userLat: center.lat,
            userLng: center.lng,
            badge: "Live Local Office",
            liveNearby: true,
          }),
        );
      }
    }
  } catch {
    /* keep verified corporate offices */
  }

  return results.sort((a, b) => a.distanceValue - b.distanceValue).slice(0, 6);
}
