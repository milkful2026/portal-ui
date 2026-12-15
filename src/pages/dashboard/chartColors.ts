/** Dashboard chart colours (light mode — the portal has no dark theme).
 *
 * - DATA: the one hue for single-series bars (magnitude).
 * - CONTEXT: grey for reference marks beside the data (e.g. a low-stock
 *   level), so the data bar stays the thing you read.
 * - CATEGORY: fixed-order hues for charts whose parts ARE the subject
 *   (customer statuses). Checked for colour-blind separation as a set; the
 *   orange and aqua are under 3:1 contrast on white, so those charts always
 *   print their values (slice labels and legend counts).
 *
 * Kept apart from the theme's green brand colour and its status colours,
 * which mean "primary action" and "good/bad" elsewhere in the portal. */
export const CHART_DATA = '#257de0';
export const CHART_CONTEXT = '#c2c2c2';
export const CHART_CATEGORY = ['#257de0', '#f47230', '#00b894'] as const;
