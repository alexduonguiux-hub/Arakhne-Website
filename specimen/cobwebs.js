// Where old cobwebs hang on the big lines of the specimen, as src/data/cobwebs.json says it for the site:
// in ems from the first letter's origin, y upwards. By page, then by line (lines.json).
// To find a place for another one, open the page with ?grid.
const web = (a, b, pull, bow, dense, seed) => ({ a, b, pull, bow, dense, seed })
export const cobwebs = {
  '#giant': [
    ['figures', web([[2.93, 0.62], [3.24, 0.66]], [[3.05, 0.1], [3.4, 0.34]], [3.34, 0.62], 0.24, 0.42, 11)],
    ['lower2', web([[3.52, 0.05], [3.6, 0.44]], [[3.58, 0.01], [4.6, 0.02]], [3.5, -0.04], 0.3, 0.5, 19)],
  ],
  '#shout': [
    ['thread', web([[2.05, 0.6], [1.93, 0.06]], [[2.1, 0.67], [3.0, 0.68]], [2.06, 0.74], 0.33, 0.5, 29)],
  ],
  '#caps': [
    ['caps2', web([[2.44, 0.06], [2.44, 0.66]], [[2.5, 0.01], [3.62, 0.01]], [2.4, -0.03], 0.33, 0.5, 19)],
    ['caps3', web([[3.6, 0.62], [3.6, 0.08]], [[3.66, 0.69], [4.6, 0.69]], [3.56, 0.74], 0.33, 0.45, 53)],
  ],
  '#caps-italic': [
    ['slant1', web([[3.2, 0.6], [3.08, 0.06]], [[3.26, 0.68], [4.06, 0.7]], [3.2, 0.74], 0.33, 0.5, 13)],
    ['slant2', web([[2.3, 0.06], [2.42, 0.66]], [[2.36, 0.01], [3.4, 0.01]], [2.25, -0.03], 0.33, 0.45, 67)],
  ],
  '#languages': [
    ['languages', web([[3.34, 0.66], [3.34, 0.08]], [[3.4, 0.71], [4.5, 0.7]], [3.3, 0.75], 0.34, 0.5, 13), web([[1.37, 0.16], [1.02, 0.64]], [[1.41, 0.18], [1.41, 0.66]], [1.41, 0.08], 0.3, 0.3, 31)],
  ],
}
