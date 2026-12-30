import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';

// SheetJS Community Edition does not write unlocked cell styles. Add them to
// the generated XLSX so Excel can protect headings and formulas while allowing
// edits to the four teacher-entry columns. This is an editing aid, not security.
export function protectResultsWorkbook(bytes: Uint8Array, count: number): Uint8Array {
  const files = unzipSync(bytes);
  const stylesPath = 'xl/styles.xml';
  const sheetPath = 'xl/worksheets/sheet1.xml';
  if (!files[stylesPath] || !files[sheetPath]) throw new Error('Invalid results workbook');
  let styles = strFromU8(files[stylesPath]);
  const match = styles.match(/<cellXfs count="(\d+)"[^>]*>/);
  if (!match || !styles.includes('</cellXfs>')) throw new Error('Workbook styles are unavailable');
  const unlocked = Number(match[1]);
  styles = styles.replace(match[0], match[0].replace(/count="\d+"/, `count="${unlocked + 1}"`))
    .replace('</cellXfs>', '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyProtection="1"><protection locked="0"/></xf></cellXfs>');
  let sheet = strFromU8(files[sheetPath]);
  if (!sheet.includes('</sheetData>')) throw new Error('Workbook sheet data is unavailable');
  sheet = sheet.replace(/<c\b([^>]*\br="([B-E])(\d+)"[^>]*)>/g, (tag, attrs: string, _col: string, row: string) => {
    if (Number(row) < 8 || Number(row) >= 8 + count) return tag;
    return `<c${attrs.replace(/\s+s="\d+"/g, '')} s="${unlocked}">`;
  });
  sheet = sheet.replace('</sheetData>', '</sheetData><sheetProtection sheet="1" objects="1" scenarios="1"/>');
  files[stylesPath] = strToU8(styles);
  files[sheetPath] = strToU8(sheet);
  return zipSync(files);
}
