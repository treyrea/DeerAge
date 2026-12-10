/**
 * Rack point count (for example "5x5" or "10 points") is not shown anywhere in the app.
 * Dec 10, 2026: Trey hid it because the count from one photo is not reliable enough to show
 * (the rack point-count test failed its bars). The backend still sends and stores the fields.
 * Flip this to true to bring the displays back. Tests lock it to false.
 */
export const SHOW_POINT_COUNT = false;
