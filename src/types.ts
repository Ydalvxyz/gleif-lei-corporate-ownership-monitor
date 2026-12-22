export type SourceId = "gleif-issued-recent" | "gleif-lapsed-alerts";

export const ALL_SOURCES: SourceId[] = ["gleif-issued-recent", "gleif-lapsed-alerts"];

export interface ActorInput {
  sources?: SourceId[];
  countries?: string[];
  leiCodes?: string[];
  entityNameQuery?: string;
  resolveParents?: boolean;
  maxItems?: number;
  maxItemsPerSource?: number;
  keywords?: string[];
  sinceDate?: string;
}

export interface GleifLeiRecord {
  recordId: string;
  source: SourceId;
  lei: string;
  legalName: string;
  registrationStatus: string;
  entityStatus: string;
  country: string;
  jurisdiction: string | null;
  city: string | null;
  postalCode: string | null;
  addressLine: string | null;
  entityCategory: string | null;
  legalFormCode: string | null;
  registrationAuthorityId: string | null;
  commercialRegisterNumber: string | null;
  bicCodes: string[];
  initialRegistrationDate: string | null;
  lastUpdateDate: string | null;
  nextRenewalDate: string | null;
  managingLou: string | null;
  corroborationLevel: string | null;
  hasDirectParent: boolean;
  directParentLei: string | null;
  directParentName: string | null;
  hasUltimateParent: boolean;
  ultimateParentLei: string | null;
  ultimateParentName: string | null;
  url: string;
  scrapedAt: string;
}
