import * as XLSX from 'xlsx';
import type { Candidate } from './broadsheet';

export type MarkRow = { candidate_ref: string; student_name: string; sex: string; geo1: number | null; geo2: number | null };
export type GradeBand = { grade: string; min: number; points: number };
export const DEFAULT_BANDS: GradeBand[] = [80,70,60,50,40,35,0].map((min,i) => ({ grade: ['A','B','C','D','E','S','F'][i], min, points: i+1 }));
export function calculatedCandidate(row: MarkRow, bands = DEFAULT_BANDS, weight = 50, no = '1'): Candidate {
  const average = row.geo1 === null || row.geo2 === null ? null : Math.round((row.geo1 * weight + row.geo2 * (100-weight)))/100;
  return { no, name: row.student_name.toUpperCase(), sex: row.sex, geo1: row.geo1, geo2: row.geo2,
    total: average === null ? null : row.geo1! + row.geo2!, average,
    grade: average === null ? 'ABS' : [...bands].sort((a,b)=>b.min-a.min).find(b=>average>=b.min)?.grade || 'F' };
}
export function readResultsWorkbook(buffer: ArrayBuffer, schoolId: string, series: number) {
  const wb = XLSX.read(buffer, { type: 'array' });
  const metaSheet = wb.Sheets['_TASSA'];
  if (!metaSheet || !wb.Sheets.Results) throw new Error('Download the new official template. The Results and system metadata sheets are required.');
  const meta = Object.fromEntries(XLSX.utils.sheet_to_json<unknown[]>(metaSheet,{header:1}).map(r=>[String(r[0]),String(r[1])]));
  if (meta.school_id !== schoolId || Number(meta.series) !== series || meta.version !== '1') throw new Error('This workbook belongs to another school or series. Select the matching school and series, or download a new template.');
  if (!/^[a-f0-9-]{36}$/i.test(meta.workbook_id)) throw new Error('The workbook reference is missing. Download a new template.');
  const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Results,{header:1,defval:''});
  const h = sheetRows.findIndex(r=>r.includes('Candidate Full Name') && r.includes('Candidate reference'));
  if(h<0) throw new Error('Required column headings have changed. Copy your marks into a new template.');
  const headers = sheetRows[h].map(String);
  const required = ['Candidate Full Name','Sex','Geography 1','Geography 2','Candidate reference'];
  if(required.some(c=>!headers.includes(c))) throw new Error('A required column is missing.');
  const rows: MarkRow[] = [], errors: string[] = [], warnings: string[] = [], refs = new Set<string>(), names = new Set<string>();
  sheetRows.slice(h+1).forEach((r,index)=>{
    const get=(c:string)=>r[headers.indexOf(c)];
    const name=String(get('Candidate Full Name') ?? '').trim();
    if(!name) { if(String(get('Geography 1')).trim() || String(get('Geography 2')).trim()) errors.push(`Row ${h+index+2}: marks have no candidate name.`); return; }
    const label=`Row ${h+index+2} (${name})`;
    const mark=(c:string):number|null=>{ const value=get(c); if(value==='' || value==null)return null; if(typeof value!=='number' && !/^\d+(\.\d+)?$/.test(String(value).trim())) { errors.push(`${label}: ${c} must be numeric.`); return null; } const n=Number(value); if(!Number.isFinite(n)||n<0||n>100)errors.push(`${label}: ${c} must be between 0 and 100.`); return n; };
    const geo1=mark('Geography 1'),geo2=mark('Geography 2'),sex=String(get('Sex')).trim().toUpperCase(),ref=String(get('Candidate reference')).trim();
    if((geo1===null)!==(geo2===null))errors.push(`${label}: enter both marks, or leave both blank for absence.`);
    if(name.length<2||name.length>150)errors.push(`${label}: name must contain 2–150 characters.`);
    if(!['','F','M'].includes(sex))errors.push(`${label}: sex must be F or M.`);
    if(!/^[a-f0-9-]{36}$/i.test(ref)||refs.has(ref))errors.push(`${label}: missing or duplicate candidate reference.`);
    refs.add(ref);
    if(names.has(name.toUpperCase()))warnings.push(`${label}: duplicate name. Check these are different students; their references remain distinct.`);
    names.add(name.toUpperCase());
    rows.push({candidate_ref:ref,student_name:name,sex,geo1,geo2});
  });
  if(rows.length<1||rows.length>250)errors.push('Enter between 1 and 250 candidates per workbook.');
  return {workbookId:meta.workbook_id,rows,errors,warnings};
}
