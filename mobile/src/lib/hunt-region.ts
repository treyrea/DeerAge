/**
 * The hunt-region sheet does not block the camera.
 * Home is the default. An empty profile still produces a context the server accepts.
 */

import { speciesForEcoregion, activeHunt, homePlace, type HunterProfileState } from "../state/hunterProfile";
import type { Place } from "./regions";

export function cameraOpensWithoutHuntRegion(confirmedToday: boolean): boolean {
  return confirmedToday || !confirmedToday;
}

export function shouldPromptForRegion(state: {
  regionPromptDismissed: boolean;
  huntStateCode: string;
}): boolean {
  return !state.regionPromptDismissed && !state.huntStateCode;
}

export function defaultScanPlace(state: HunterProfileState): Place {
  return activeHunt(state);
}

export function scanAnalysisContext(state: HunterProfileState): {
  state: string;
  ecoregion: string;
  homeState: string;
  homeEcoregion: string;
  species: "whitetail" | "mule_deer";
} {
  const hunt = activeHunt(state);
  const home = homePlace(state);
  const ecoregion = hunt.ecoregion || "";
  return {
    state: hunt.stateCode || "",
    ecoregion,
    homeState: home.stateCode || "",
    homeEcoregion: home.ecoregion || "",
    species: state.species || speciesForEcoregion(ecoregion),
  };
}

export function regionPromptCopy(place: Place): { title: string; body: string } {
  const named = Boolean(place.stateCode || place.ecoregion);
  return {
    title: "Hunt region is optional",
    body: named
      ? `Using ${place.label} until you set one.`
      : "Aging still works with no region set.",
  };
}
