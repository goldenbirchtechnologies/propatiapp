import type { AgentLicenseBoard } from "@prisma/client";

export const DIRECTORY_CREDENTIAL_OPTIONS: ReadonlyArray<{
  value: AgentLicenseBoard;
  label: string;
  description: string;
}> = [
  {
    value: "LASRERA",
    label: "LASRERA",
    description: "Lagos State Real Estate Regulatory Authority",
  },
  {
    value: "ESVARBON",
    label: "ESVARBON",
    description: "Estate Surveyors and Valuers Registration Board of Nigeria",
  },
  {
    value: "NIESV",
    label: "NIESV",
    description: "Nigerian Institution of Estate Surveyors and Valuers",
  },
  {
    value: "EAR",
    label: "EAR credential",
    description: "Professional credential recorded as EAR",
  },
];

export const DIRECTORY_CLASSIFICATIONS = [
  { value: "individual", label: "Individual agent" },
  { value: "broker", label: "Independent broker" },
  { value: "agency", label: "Agency" },
  { value: "affiliated", label: "Agency representative" },
] as const;

export type DirectoryClassification =
  (typeof DIRECTORY_CLASSIFICATIONS)[number]["value"];

export const DIRECTORY_EXPERIENCE_RANGES = [
  { value: "0-2", label: "0-2 years" },
  { value: "3-5", label: "3-5 years" },
  { value: "6-10", label: "6-10 years" },
  { value: "11-20", label: "11-20 years" },
  { value: "20+", label: "20+ years" },
] as const;

export type DirectoryExperienceRange =
  (typeof DIRECTORY_EXPERIENCE_RANGES)[number]["value"];

export const DIRECTORY_SERVICE_OPTIONS = [
  "Property Sales",
  "Property Purchases",
  "Residential Rentals",
  "Commercial Rentals",
  "Property Leasing",
  "Property Management",
  "Short-let Management",
  "Land Sales",
  "Property Development Marketing",
] as const;

export const DIRECTORY_SPECIALIZATION_OPTIONS = [
  "Apartments",
  "Residential Houses",
  "Commercial Properties",
  "Land and Plots",
  "Luxury Properties",
  "New Developments",
  "Industrial Properties",
] as const;

export const DIRECTORY_RATING_OPTIONS = [
  { value: "reviewed", label: "Has verified reviews" },
  { value: "4", label: "4.0 stars and above" },
  { value: "3", label: "3.0 stars and above" },
] as const;

export type DirectoryRatingFilter =
  (typeof DIRECTORY_RATING_OPTIONS)[number]["value"];

export const DIRECTORY_SORT_OPTIONS = [
  { value: "experience", label: "Most experienced" },
  { value: "rating", label: "Highest rated" },
  { value: "listings", label: "Most active listings" },
  { value: "name", label: "Alphabetical" },
] as const;

export type DirectorySort = (typeof DIRECTORY_SORT_OPTIONS)[number]["value"];

export const NIGERIAN_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT",
  "Federal Capital Territory",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
] as const;

const NIGERIAN_STATE_SET = new Set(
  NIGERIAN_STATES.map((state) => state.toLowerCase()),
);

export function isNigerianState(value: string): boolean {
  return NIGERIAN_STATE_SET.has(value.trim().toLowerCase());
}

export function credentialLabel(board: AgentLicenseBoard): string {
  return (
    DIRECTORY_CREDENTIAL_OPTIONS.find((option) => option.value === board)
      ?.label ?? board
  );
}

export function classificationFor(input: {
  isAgency: boolean;
  agentType?: "independent" | "affiliated" | "broker" | null;
}): DirectoryClassification {
  if (input.agentType === "affiliated") return "affiliated";
  if (input.agentType === "broker" && input.isAgency) return "agency";
  if (input.agentType === "broker") return "broker";
  return "individual";
}

export function classificationLabel(value: DirectoryClassification): string {
  return (
    DIRECTORY_CLASSIFICATIONS.find((option) => option.value === value)?.label ??
    "Individual agent"
  );
}

export function experienceMatches(
  range: DirectoryExperienceRange,
  years: number | null,
  storedRange?: string | null,
): boolean {
  if (years !== null) {
    if (range === "0-2") return years <= 2;
    if (range === "3-5") return years >= 3 && years <= 5;
    if (range === "6-10") return years >= 6 && years <= 10;
    if (range === "11-20") return years >= 11 && years <= 20;
    return years >= 20;
  }
  return storedRange === range;
}
