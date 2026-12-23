/**
 * Maps German 5-digit postal codes (PLZ) and Kleinanzeigen alt-text hints
 * to the 16 official German Bundesländer (regions).
 */

export const BUNDESLAENDER = [
  'Baden-Württemberg',
  'Bayern',
  'Berlin',
  'Brandenburg',
  'Bremen',
  'Hamburg',
  'Hessen',
  'Mecklenburg-Vorpommern',
  'Niedersachsen',
  'Nordrhein-Westfalen',
  'Rheinland-Pfalz',
  'Saarland',
  'Sachsen',
  'Sachsen-Anhalt',
  'Schleswig-Holstein',
  'Thüringen',
];

const PLZ_RANGES = [
  [1001, 1936, 'Sachsen'],
  [1941, 1998, 'Brandenburg'],
  [2601, 2999, 'Sachsen'],
  [3001, 3253, 'Brandenburg'],
  [4001, 4579, 'Sachsen'],
  [4580, 4639, 'Thüringen'],
  [4641, 4889, 'Sachsen'],
  [4891, 4938, 'Brandenburg'],
  [6001, 6548, 'Sachsen-Anhalt'],
  [6551, 6578, 'Thüringen'],
  [6601, 6928, 'Sachsen-Anhalt'],
  [7301, 7919, 'Thüringen'],
  [7920, 7950, 'Sachsen'],
  [7951, 7989, 'Thüringen'],
  [8001, 9669, 'Sachsen'],
  [10115, 14199, 'Berlin'],
  [14401, 16949, 'Brandenburg'],
  [17001, 17256, 'Mecklenburg-Vorpommern'],
  [17258, 17337, 'Brandenburg'],
  [17338, 19273, 'Mecklenburg-Vorpommern'],
  [19274, 19357, 'Brandenburg'],
  [19358, 19417, 'Mecklenburg-Vorpommern'],
  [20001, 21149, 'Hamburg'],
  [21202, 21449, 'Niedersachsen'],
  [21451, 21529, 'Schleswig-Holstein'],
  [21601, 21789, 'Niedersachsen'],
  [22001, 22769, 'Hamburg'],
  [22801, 25999, 'Schleswig-Holstein'],
  [26001, 27499, 'Niedersachsen'],
  [27501, 27580, 'Bremen'],
  [27607, 27809, 'Niedersachsen'],
  [28001, 28779, 'Bremen'],
  [28801, 29699, 'Niedersachsen'],
  [30001, 31868, 'Niedersachsen'],
  [32001, 33829, 'Nordrhein-Westfalen'],
  [34001, 34399, 'Hessen'],
  [34401, 34439, 'Nordrhein-Westfalen'],
  [34441, 36399, 'Hessen'],
  [36401, 36469, 'Thüringen'],
  [37001, 37199, 'Niedersachsen'],
  [37201, 37299, 'Hessen'],
  [37301, 37359, 'Thüringen'],
  [37401, 38479, 'Niedersachsen'],
  [38481, 38489, 'Sachsen-Anhalt'],
  [38501, 38729, 'Niedersachsen'],
  [38801, 39649, 'Sachsen-Anhalt'],
  [40001, 48499, 'Nordrhein-Westfalen'],
  [48501, 48531, 'Niedersachsen'],
  [48541, 48739, 'Nordrhein-Westfalen'],
  [49001, 49459, 'Niedersachsen'],
  [49461, 49549, 'Nordrhein-Westfalen'],
  [49551, 49849, 'Niedersachsen'],
  [50126, 53359, 'Nordrhein-Westfalen'],
  [53401, 53579, 'Rheinland-Pfalz'],
  [53581, 53949, 'Nordrhein-Westfalen'],
  [54181, 56869, 'Rheinland-Pfalz'],
  [57001, 57489, 'Nordrhein-Westfalen'],
  [57501, 57648, 'Rheinland-Pfalz'],
  [58001, 59969, 'Nordrhein-Westfalen'],
  [60001, 63699, 'Hessen'],
  [63701, 63939, 'Bayern'],
  [64201, 65399, 'Hessen'],
  [65510, 65629, 'Hessen'],
  [65701, 65936, 'Hessen'],
  [66001, 66649, 'Saarland'],
  [66651, 67829, 'Rheinland-Pfalz'],
  [68001, 69518, 'Baden-Württemberg'],
  [70001, 79879, 'Baden-Württemberg'],
  [80001, 87789, 'Bayern'],
  [88001, 88719, 'Baden-Württemberg'],
  [89001, 89198, 'Baden-Württemberg'],
  [89201, 89449, 'Bayern'],
  [89501, 89619, 'Baden-Württemberg'],
  [90001, 96489, 'Bayern'],
  [96501, 96529, 'Thüringen'],
  [97001, 97909, 'Bayern'],
  [97911, 97999, 'Baden-Württemberg'],
  [98501, 99998, 'Thüringen'],
];

/**
 * Resolve a German Bundesland from a 5-digit PLZ and optional image alt-text.
 */
export function resolveRegion(plz, altText = '') {
  if (altText) {
    for (const state of BUNDESLAENDER) {
      if (altText.includes(state)) {
        return state;
      }
    }
  }

  const num = Number.parseInt(String(plz || '').trim(), 10);
  if (!Number.isNaN(num)) {
    for (const [min, max, state] of PLZ_RANGES) {
      if (num >= min && num <= max) {
        return state;
      }
    }
  }

  return 'Deutschland';
}
