interface GitHubCredits {
  handle: string;
  prs: number;
  activity: PublicActivity;
  mode: 'solo' | 'previous' | 'friend';
  other: number | null;
  identity: boolean;
  avatar: ImageBitmap | null;
}
interface Edition {
  kin: Kin;
  serial: string;
  born: string;
  edition: number;
  year: number;
  archetype: string;
  bpm: number;
  melody: number[];
  demo: boolean;
}
interface Snapshot {
  companion?: Kin;
  scope: string;
  start: string;
  cutoff: string;
  range: string;
  badge: string;
  all: boolean;
  index: number;
  total: number;
  active: number;
  days: number;
  sessions: number | null;
  mix: TokenMix | null;
  levels: number[];
  peak: number;
  seed: number;
  showNumbers: boolean;
  partial: boolean;
  demoMode: boolean;
  facts: string[][];
  gh: GitHubCredits | null;
  pocket?: Kin;
}
interface Window {
  webkitAudioContext?: typeof AudioContext;
  onKeykinReady?: () => void;
  onKeykinGesture?: () => void;
  exportForCodex?: () => Promise<string>;
}
