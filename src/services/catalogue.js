// Same prices as the original Google Sheet "Items".
const CATALOGUE = {
  'Chocolate Truffle': { '250g': 250, '500g': 450, '1kg': 850 },
  'Black Forest': { '250g': 280, '500g': 400, '1kg': 750 },
  'Strawberry': { '250g': 270, '500g': 350, '1kg': 650 },
  'Vanilla': { '250g': 200, '500g': 300, '1kg': 550 },
};
const SIZES = ['250g', '500g', '1kg'];
const flavours = () => Object.keys(CATALOGUE);
const price = (f, s) => (CATALOGUE[f] && CATALOGUE[f][s]) || null;
module.exports = { CATALOGUE, SIZES, flavours, price };
