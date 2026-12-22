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
// Only coarse categories and distributions cross the opaque reader boundary.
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
type ReaderRequest = ({ files: File[]; report?: never } | { report: string; files?: never }) & {
  year?: number;
  through?: string;
};
type ReaderReply =
  | { step: number; all: number }
  | { result: UsageData }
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
