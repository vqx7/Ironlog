/* Where the phone is from, as far as its language says, for what a new install starts with. */

/* A new install starts in the unit gyms use where the phone is from; the first pages show it, with the other a tap
   away. Pounds where plates are in pounds, a judgment, not a survey: the United States and Canada, and the two other
   countries that measure in pounds. A phone that names no region stays in pounds, as every install did before. */
/** The regions whose gyms load in pounds (above). */
const LB_REGIONS: readonly string[] = ['US', 'CA', 'LR', 'MM'];
/** The unit of the phone's region, or null where it names none. */
export function regionUnit(): 'lb' | 'kg' | null {
  try {
    const { region } = new Intl.Locale(navigator.language).maximize();
    return region ? (LB_REGIONS.includes(region) ? 'lb' : 'kg') : null;
  } catch (e) {
    // A browser without Intl.Locale, or a language tag it cannot read: no region.
    return null;
  }
}
