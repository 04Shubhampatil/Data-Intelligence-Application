/**
 * Open posts shown on the public Jobs page (/jobs).
 *
 * Source: Commissionerate of Animal Husbandry, Maharashtra — letters "सर्वसा 1 / प्र.क्र. 42 / गट-ड पदे / बाह्यस्त्रोत पदे"
 * dated 04-09-2026 (district-wise statement of Group D staff in veterinary dispensaries) and 15-09-2026
 * (qualification and wage fixation). One post — Multipurpose Worker (Group D, outsourced) — is open in every
 * district; the vacancy figures below are the "रिक्त" columns of the district summary table.
 */

export const JOB = {
  title: "Multipurpose Worker (Group D)",
  titleMr: "बहुउद्देशीय कर्मचारी (गट-ड, बाह्यस्त्रोत)",
  employer: "Veterinary dispensaries under the Zilla Parishads, Commissionerate of Animal Husbandry, Maharashtra",
  employerMr: "जिल्हा परिषदांच्या अखत्यारितील पशुवैद्यकीय चिकित्सालये",
  engagement: "Outsourced (through an external agency)",
  qualifications: [
    "Passed 10th standard (SSC).",
    "Passed a diploma in an animal husbandry course.",
    "Able to control, tie, catch and restrain livestock so that veterinary care can be given at the dispensary.",
  ],
  qualificationsMr: [
    "इयत्ता १० वी उत्तीर्ण.",
    "पशुसंवर्धन विषयक अभ्यासक्रमातील पदविका उत्तीर्ण.",
    "पशुवैद्यकीय संस्थेमध्ये पशुधनास सेवा देण्यासाठी पशु नियंत्रित करणे, बांधणे, पकडणे, पाडणे इत्यादी कार्यामध्ये सक्षम.",
  ],
  /** Labour Commissioner circular dated 05-08-2026, serial 48 (shops & commercial establishments), unskilled. Rupees per month. */
  wages: [
    { zone: "Zone 1", basic: 10021, special: 4134, minimum: 14155 },
    { zone: "Zone 2", basic: 9425, special: 4134, minimum: 13559 },
    { zone: "Zone 3", basic: 8828, special: 4134, minimum: 12962 },
  ],
  source: "Commissionerate of Animal Husbandry letters dated 04-09-2026 and 15-09-2026",
} as const;

export const DIVISIONS = ["Pune", "Konkan", "Nashik", "Chhatrapati Sambhajinagar", "Latur", "Amravati", "Nagpur"] as const;
export type Division = (typeof DIVISIONS)[number];

type Counts = { sanctioned: number; working: number; vacant: number };
export type JobPosition = {
  /** Stable id used in the URL and stored with each application. */
  slug: string;
  district: string;
  districtMr: string;
  division: Division;
  /** Name of this district in the app's District table (for district-wise access). */
  dbName: string;
  /** State-level (राज्यस्तरीय) dispensaries. */
  state: Counts;
  /** Local-level (स्थानिकस्तरीय) dispensaries. */
  local: Counts;
};

const row = (
  district: string, districtMr: string, division: Division, dbName: string,
  s: [number, number, number], l: [number, number, number],
): JobPosition => ({
  slug: `multipurpose-worker-${district.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`,
  district, districtMr, division, dbName,
  state: { sanctioned: s[0], working: s[1], vacant: s[2] },
  local: { sanctioned: l[0], working: l[1], vacant: l[2] },
});

/** All 36 districts, in the order of the source table. [sanctioned dispensaries, Group D staff working, vacant]. */
export const JOB_POSITIONS: JobPosition[] = [
  row("Pune", "पुणे", "Pune", "PUNE", [88, 35, 53], [221, 125, 96]),
  row("Satara", "सातारा", "Pune", "SATARA", [16, 3, 13], [164, 73, 91]),
  row("Sangli", "सांगली", "Pune", "SANGLI", [45, 5, 40], [97, 41, 56]),
  row("Kolhapur", "कोल्हापूर", "Pune", "KOLHAPUR", [30, 14, 16], [132, 66, 66]),
  row("Solapur", "सोलापूर", "Pune", "SOLAPUR", [0, 0, 0], [199, 78, 121]),
  row("Mumbai City", "मुंबई शहर", "Konkan", "MUMBAI", [0, 0, 0], [0, 0, 0]),
  row("Mumbai Suburban", "मुंबई उपनगर", "Konkan", "MUMBAI", [0, 0, 0], [0, 0, 0]),
  row("Thane", "ठाणे", "Konkan", "THANE", [0, 0, 0], [63, 34, 29]),
  row("Palghar", "पालघर", "Konkan", "PALGHAR", [0, 0, 0], [80, 38, 42]),
  row("Raigad", "रायगड", "Konkan", "RAIGAD", [15, 6, 9], [91, 37, 54]),
  row("Ratnagiri", "रत्नागिरी", "Konkan", "RATNAGIRI", [75, 8, 67], [67, 28, 39]),
  row("Sindhudurg", "सिंधुदुर्ग", "Konkan", "SINDHUDURG", [19, 8, 11], [68, 21, 47]),
  row("Nashik", "नाशिक", "Nashik", "NASHIK", [15, 1, 14], [234, 109, 125]),
  row("Jalgaon", "जळगाव", "Nashik", "JALGAON", [22, 2, 20], [144, 105, 39]),
  row("Dhule", "धुळे", "Nashik", "DHULE", [39, 1, 38], [73, 20, 53]),
  row("Nandurbar", "नंदुरबार", "Nashik", "NANDURBAR", [14, 3, 11], [83, 27, 56]),
  row("Ahilyanagar", "अहिल्यानगर", "Nashik", "AHILYANAGAR", [0, 0, 0], [208, 28, 180]),
  row("Chhatrapati Sambhajinagar", "छत्रपती संभाजीनगर", "Chhatrapati Sambhajinagar", "CHH. SAMBHAJI NAGAR", [32, 6, 26], [82, 41, 41]),
  row("Jalna", "जालना", "Chhatrapati Sambhajinagar", "JALNA", [39, 2, 37], [57, 37, 20]),
  row("Beed", "बीड", "Chhatrapati Sambhajinagar", "BEED", [15, 3, 12], [134, 72, 62]),
  row("Parbhani", "परभणी", "Chhatrapati Sambhajinagar", "PARBHANI", [3, 2, 1], [75, 51, 24]),
  row("Latur", "लातूर", "Latur", "LATUR", [0, 0, 0], [121, 78, 43]),
  row("Hingoli", "हिंगोली", "Latur", "HINGOLI", [0, 0, 0], [64, 61, 3]),
  row("Nanded", "नांदेड", "Latur", "NANDED", [0, 0, 0], [167, 87, 80]),
  row("Dharashiv", "धाराशिव", "Latur", "DHARASHIV", [0, 0, 0], [92, 57, 35]),
  row("Amravati", "अमरावती", "Amravati", "AMRAVATI", [59, 8, 51], [93, 21, 72]),
  row("Buldhana", "बुलढाणा", "Amravati", "BULDHANA", [0, 0, 0], [114, 36, 78]),
  row("Yavatmal", "यवतमाळ", "Amravati", "YAVATMAL", [0, 0, 0], [173, 57, 116]),
  row("Washim", "वाशिम", "Amravati", "WASHIM", [0, 0, 0], [56, 27, 29]),
  row("Akola", "अकोला", "Amravati", "AKOLA", [0, 0, 0], [67, 36, 31]),
  row("Nagpur", "नागपूर", "Nagpur", "NAGPUR", [73, 12, 61], [87, 52, 35]),
  row("Wardha", "वर्धा", "Nagpur", "WARDHA", [15, 4, 11], [82, 36, 46]),
  row("Bhandara", "भंडारा", "Nagpur", "BHANDARA", [26, 3, 23], [51, 35, 16]),
  row("Gondia", "गोंदिया", "Nagpur", "GONDIA", [26, 5, 21], [68, 27, 41]),
  row("Chandrapur", "चंद्रपूर", "Nagpur", "CHANDRAPUR", [0, 0, 0], [141, 56, 85]),
  row("Gadchiroli", "गडचिरोली", "Nagpur", "GADCHIROLI", [0, 0, 0], [125, 69, 56]),
];

export const vacancies = (p: JobPosition) => p.state.vacant + p.local.vacant;
export const isOpen = (p: JobPosition) => vacancies(p) > 0;
export const findPosition = (slug: string) => JOB_POSITIONS.find((p) => p.slug === slug);
export const JOB_SLUGS = JOB_POSITIONS.map((p) => p.slug);
export const positionLabel = (p: JobPosition) => `${JOB.title} — ${p.district}`;

/** Statewide totals, as printed in the last row of the source table (666 / 131 / 535 and 3773 / 1766 / 2007). */
export const JOB_TOTALS = JOB_POSITIONS.reduce(
  (t, p) => ({
    state: { sanctioned: t.state.sanctioned + p.state.sanctioned, working: t.state.working + p.state.working, vacant: t.state.vacant + p.state.vacant },
    local: { sanctioned: t.local.sanctioned + p.local.sanctioned, working: t.local.working + p.local.working, vacant: t.local.vacant + p.local.vacant },
  }),
  { state: { sanctioned: 0, working: 0, vacant: 0 }, local: { sanctioned: 0, working: 0, vacant: 0 } },
);

export const APPLICATION_STATUSES = ["PENDING", "SHORTLISTED", "SELECTED", "REJECTED"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const STATUS_LABEL: Record<ApplicationStatus, string> = { PENDING: "New", SHORTLISTED: "Shortlisted", SELECTED: "Selected", REJECTED: "Rejected" };
