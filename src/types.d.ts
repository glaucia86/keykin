// Shared data contracts. The window and the isolated worker compile separately.
type TokenMix = [uncached: number, cached: number, output: number];
interface Month {
  days: number;
  active: number;
  total: number;
  bands: number[];
  mix?: TokenMix | null;
  expected?: number;
}
// The recap consumes coarse categories and distributions.
interface ActivitySignals {
  period: number;
  span: number;
  cadence: number;
  weekends: number;
  cluster: boolean;
  motif: number[];
}
interface UsageData {
  signals?: ActivitySignals;
  companion?: Kin;
  kind: 'device' | 'report' | 'demo';
  months: (Month | null)[];
  end: string;
  previous?: number;
  files?: number;
  skipped?: number;
  uncertain?: boolean;
}
type StudioData = UsageData | { kind: 'pocket'; pocket: Kin; editionId?: number };
// A missing calendar date is unknown. An explicit zero is a reported day.
type UsageDay = { date: string; tokens: number; mix?: TokenMix | null };
interface UsageSummary {
  version: 1;
  year: number;
  timeZone: string;
  source: 'device' | 'report' | 'transfer';
  generatedAt: string;
  days: UsageDay[];
  coverage: 'partial' | 'complete' | 'unknown';
  uncertain?: boolean;
  skipped?: number;
}
type ReaderRequest = ({ files: File[]; report?: never } | { report: string; files?: never }) & {
  year?: number;
  through?: string;
  usage?: {
    timeZone: string;
    generatedAt: string;
    includeRecap?: boolean;
    strictReportYear?: boolean;
  };
};
type ReaderReply =
  | { step: number; all: number }
  | { result: UsageData }
  | { usage: UsageSummary; recap?: UsageData }
  | { failure: 'blocked' | 'range' | 'empty' | 'report' | 'limit' };
interface PublicActivity {
  handle: string;
  prs: number;
  opened: number | null;
  issues: number | null;
  reviews: number | null;
  sample?: boolean;
}
interface Kin {
  eyeColor?: string;
  texture?: number;
  antenna?: number;
  archetype?: string;
  badges?: number;
  tone: number;
  form: number;
  eye: number;
  led: number;
  key: number;
  ears: number;
  coat: number;
  pace: number;
  meter: number;
  nameId: number;
  name: string;
  tempo: number;
  mix: number[];
}
