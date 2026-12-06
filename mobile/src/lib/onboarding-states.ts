/**
 * Home states shown on the first onboarding step.
 */

import type { HuntGoal, LandType } from "../state/hunterProfile";

export const STATES: { code: string; name: string; ecoregion: string }[] = [
  { code: "AL", name: "Alabama", ecoregion: "Southeast" },
  { code: "AR", name: "Arkansas", ecoregion: "Southeast" },
  { code: "AZ", name: "Arizona", ecoregion: "West/mule deer" },
  { code: "CO", name: "Colorado", ecoregion: "West/mule deer" },
  { code: "FL", name: "Florida", ecoregion: "Southeast" },
  { code: "GA", name: "Georgia", ecoregion: "Southeast" },
  { code: "IA", name: "Iowa", ecoregion: "Midwest" },
  { code: "ID", name: "Idaho", ecoregion: "West/mule deer" },
  { code: "IL", name: "Illinois", ecoregion: "Midwest" },
  { code: "IN", name: "Indiana", ecoregion: "Midwest" },
  { code: "KS", name: "Kansas", ecoregion: "Plains" },
  { code: "KY", name: "Kentucky", ecoregion: "Southeast" },
  { code: "LA", name: "Louisiana", ecoregion: "Southeast" },
  { code: "MD", name: "Maryland", ecoregion: "Northeast/Mid-Atlantic" },
  { code: "MI", name: "Michigan", ecoregion: "Midwest" },
  { code: "MN", name: "Minnesota", ecoregion: "Midwest" },
  { code: "MO", name: "Missouri", ecoregion: "Midwest" },
  { code: "MS", name: "Mississippi", ecoregion: "Southeast" },
  { code: "MT", name: "Montana", ecoregion: "West/mule deer" },
  { code: "NC", name: "North Carolina", ecoregion: "Southeast" },
  { code: "ND", name: "North Dakota", ecoregion: "Plains" },
  { code: "NE", name: "Nebraska", ecoregion: "Plains" },
  { code: "NM", name: "New Mexico", ecoregion: "West/mule deer" },
  { code: "NY", name: "New York", ecoregion: "Northeast/Mid-Atlantic" },
  { code: "OH", name: "Ohio", ecoregion: "Midwest" },
  { code: "OK", name: "Oklahoma", ecoregion: "Plains" },
  { code: "OR", name: "Oregon", ecoregion: "West/mule deer" },
  { code: "PA", name: "Pennsylvania", ecoregion: "Northeast/Mid-Atlantic" },
  { code: "SC", name: "South Carolina", ecoregion: "Southeast" },
  { code: "SD", name: "South Dakota", ecoregion: "Plains" },
  { code: "TN", name: "Tennessee", ecoregion: "Southeast" },
  { code: "TX", name: "Texas", ecoregion: "" },
  { code: "UT", name: "Utah", ecoregion: "West/mule deer" },
  { code: "VA", name: "Virginia", ecoregion: "Northeast/Mid-Atlantic" },
  { code: "WI", name: "Wisconsin", ecoregion: "Midwest" },
  { code: "WV", name: "West Virginia", ecoregion: "Northeast/Mid-Atlantic" },
  { code: "WY", name: "Wyoming", ecoregion: "West/mule deer" },
  { code: "AB", name: "Alberta", ecoregion: "West/mule deer" },
  { code: "SK", name: "Saskatchewan", ecoregion: "Plains" },
];

export const TEXAS_REGIONS = [
  "East Texas Pineywoods",
  "South Texas Brush Country",
  "Hill Country/Edwards Plateau",
  "North-Central Texas prairies",
  "West Texas/Trans-Pecos",
];

export const LAND: { id: LandType; label: string }[] = [
  { id: "private", label: "Private land" },
  { id: "lease", label: "Hunting lease" },
  { id: "public", label: "Public land" },
  { id: "high_fence", label: "High fence" },
];

export const GOALS: { id: HuntGoal; label: string }[] = [
  { id: "any_buck", label: "Any buck" },
  { id: "shooters_3.5", label: "Shooters 3.5+" },
  { id: "shooters_4.5", label: "Shooters 4.5+" },
  { id: "trophy", label: "Trophy 5.5+" },
];
