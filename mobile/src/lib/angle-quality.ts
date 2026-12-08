/** Copy for a photo the score step marks as a poor angle. */

export const BETTER_PHOTO_TITLE = "Better photo needed";

export const RETAKE_SENTENCE = "Retake at rack height, from the front or the side, with both beams showing.";

export const ROUGH_LABEL = "Rough estimate";

export const SEE_ROUGH_LABEL = "See the rough estimate";

export function isPoorAngle(quality: string | null | undefined): boolean {
  return quality === "poor";
}
