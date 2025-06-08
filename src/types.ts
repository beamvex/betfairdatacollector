export interface RaceLink {
  href: string;
  text: string;
}

export interface ProcessedRaceLink extends RaceLink {
  timestamp: string;
}
