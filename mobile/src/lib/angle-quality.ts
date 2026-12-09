/** Copy for a photo the score step marks as a poor angle. */

export const BETTER_PHOTO_TITLE = "Better photo needed";

export const RETAKE_SENTENCE = "Retake at rack height, from the front or the side, with both beams showing.";

export const ROUGH_LABEL = "Rough estimate";

export const SEE_ROUGH_LABEL = "See the rough estimate";

export function isPoorAngle(quality: string | null | undefined): boolean {
  return quality === "poor";
}

/**
 * A poor-angle photo gets no inch score and no range anywhere in the app.
 * The server's wide poor-angle band is not shown; the app asks for a retake instead.
 */
export function hidesRackInches(angleQuality: string | null | undefined): boolean {
  return angleQuality === "poor";
}

/** The one plain line a poor-angle rack result shows in place of a score. */
export const POOR_ANGLE_RETAKE_LINE = "Retake at rack height, broadside or front, with both beams showing.";
