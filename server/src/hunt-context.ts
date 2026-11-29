/**
 * Hunt region is optional. The age and score prompts do not read it.
 * Missing or blank fields stay empty strings so a scan still runs.
 */

export interface OptionalHuntRegion {
  state: string;
  ecoregion: string;
  homeState: string;
  homeEcoregion: string;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function optionalHuntRegion(input: {
  state?: unknown;
  ecoregion?: unknown;
  homeState?: unknown;
  homeEcoregion?: unknown;
} | null | undefined): OptionalHuntRegion {
  const row = input ?? {};
  return {
    state: text(row.state),
    ecoregion: text(row.ecoregion),
    homeState: text(row.homeState),
    homeEcoregion: text(row.homeEcoregion),
  };
}
