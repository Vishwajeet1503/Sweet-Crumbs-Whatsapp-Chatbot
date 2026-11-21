const test = require("node:test");
const assert = require("node:assert");
const { toCsv, csvCell } = require("../scripts/backup");

test("csv cells are quoted and spreadsheet formulas are neutralised", () => {
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
  assert.equal(csvCell("=HYPERLINK(\"x\")").startsWith('"\'='), true);
  assert.equal(csvCell("-12.5"), "-12.5"); // real negative numbers stay numbers
  assert.equal(csvCell(null), "");
});

test("toCsv writes a header row and one line per row", () => {
  const out = toCsv([{ id: 1, name: "Asha" }, { id: 2, name: "Ravi, K" }]);
  assert.equal(out, 'id,name\r\n1,Asha\r\n2,"Ravi, K"\r\n');
  assert.equal(toCsv([]), "");
});