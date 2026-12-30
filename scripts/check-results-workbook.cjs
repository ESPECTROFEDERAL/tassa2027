const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const XLSX = require('xlsx');
const { unzipSync, strFromU8 } = require('fflate');

require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  module._compile(compiled, filename);
};
const { buildResultTemplateWorkbook } = require('../src/lib/resultTemplate.ts');
const { protectResultsWorkbook } = require('../src/lib/protectResultsWorkbook.ts');
const { readResultsWorkbook } = require('../src/lib/resultsWorkbook.ts');
const school = '11111111-1111-4111-8111-111111111111';
const refs = ['33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444'];
const workbook = buildResultTemplateWorkbook({
  schoolName: 'Test school', schoolId: school, seriesNumber: 6, studentCount: 2,
  workbookId: '22222222-2222-4222-8222-222222222222', candidateRefs: refs,
});
const raw = new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }));
const protectedBytes = protectResultsWorkbook(raw, 2);
const files = unzipSync(protectedBytes);
const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
const styles = strFromU8(files['xl/styles.xml']);
assert.match(sheet, /<sheetProtection /);
assert.match(styles, /<protection locked="0"\/>/);
for (const row of [8, 9]) {
  for (const col of ['B', 'C', 'D', 'E']) assert.match(sheet, new RegExp(`<c r="${col}${row}"[^>]* s="1"`));
  assert.doesNotMatch(sheet, new RegExp(`<c r="F${row}"[^>]* s="1"`));
}
const edited = XLSX.read(protectedBytes, { type: 'array' });
Object.assign(edited.Sheets.Results, {
  B8: { t: 's', v: 'Example Student' }, C8: { t: 's', v: 'F' },
  D8: { t: 'n', v: 80 }, E8: { t: 'n', v: 90 },
});
const output = XLSX.write(edited, { type: 'array', bookType: 'xlsx' });
const parsed = readResultsWorkbook(output, school, 6);
assert.equal(parsed.errors.length, 0);
assert.equal(parsed.rows[0].geo1, 80);
assert.equal(parsed.rows[0].candidate_ref, refs[0]);
assert.throws(() => readResultsWorkbook(output, school, 5), /another school or series/);
edited.Sheets.Results.D8 = { t: 'n', v: 101 };
const invalid = readResultsWorkbook(XLSX.write(edited, { type: 'array', bookType: 'xlsx' }), school, 6);
assert.ok(invalid.errors.some(e => e.includes('between 0 and 100')));
console.log('Results workbook checks passed');
