import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import ExamBroadsheet from '@/components/results/ExamBroadsheet';
import type { Candidate } from '@/lib/broadsheet';

type SchoolResult = {
  school_id: string; school_name: string; region: string; candidates: number;
  sat: number; absent: number; average: number | null; gpa: number | null;
};
type RankedStudent = {
  student_name: string; school_name: string; region: string; average: number | null;
  grade: string; position: number;
};
type PublishedCandidate = {
  student_name: string; sex: string; geo1: number | null; geo2: number | null;
  total: number | null; average: number | null; grade: string; position: number | null;
};
export type PublishedSummary = {
  published: boolean; schools: SchoolResult[]; top_students: RankedStudent[];
};

const cell = 'border-b border-border px-3 py-3 text-left';

export default function PublishedResults({ series, summary }: { series: number; summary: PublishedSummary }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const school = summary.schools.find(s => s.school_id === params.get('school'));
  const chooseSchool = (id: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set('school', id); else next.delete('school');
    next.delete('region');
    setPage(0);
    setParams(next);
  };
  const changeSeries = (value: string) => {
    setPage(0);
    setSearch('');
    setParams({ view: 'published', series: value });
  };
  const candidates = useQuery({
    queryKey: ['published-school-candidates', series, school?.school_id, page],
    enabled: !!school,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_published_school_candidates', {
        p_series: series, p_school: school!.school_id, p_page: page,
      });
      if (error) throw error;
      return (data ?? []) as unknown as PublishedCandidate[];
    },
  });
  const rows: Candidate[] = (candidates.data ?? []).map((r, i) => ({
    no: String(page * 500 + i + 1), name: r.student_name, sex: r.sex,
    geo1: r.geo1, geo2: r.geo2, total: r.total, average: r.average, grade: r.grade,
  }));
  const schools = summary.schools.filter(s =>
    `${s.school_name} ${s.region}`.toLowerCase().includes(search.trim().toLowerCase()));

  return <div className="w-full bg-background">
    <header className="page-heading"><div className="page-shell flex flex-wrap items-end justify-between gap-4">
      <div><p className="section-label mb-3">Examination results desk</p><h1 className="text-3xl font-bold text-primary">TASSA Results</h1>
        <p className="mt-2 text-muted-foreground">Published Geography examination results</p></div>
      <label className="text-sm font-semibold">Examination series
        <select className="mt-2 block h-11 rounded-md border bg-card px-3" value={series} onChange={e => changeSeries(e.target.value)}>
          {Array.from({ length: 8 }, (_, i) => <option key={i + 1} value={i + 1}>Series {i + 1}</option>)}
        </select>
      </label>
    </div></header>
    <div className="page-shell space-y-8 py-8">
      <section className="border bg-card p-5 space-y-4">
        <h2 className="text-2xl font-bold">General results</h2>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr>{['School','Region','Candidates','Sat','Absent','Average','GPA'].map(h => <th key={h} className={cell} scope="col">{h}</th>)}</tr></thead>
          <tbody>{summary.schools.map(s => <tr key={s.school_id}>
            <td className={cell}><button className="text-primary underline" onClick={() => chooseSchool(s.school_id)}>{s.school_name}</button></td>
            <td className={cell}>{s.region}</td><td className={cell}>{s.candidates}</td><td className={cell}>{s.sat}</td>
            <td className={cell}>{s.absent}</td><td className={cell}>{s.average ?? '—'}</td><td className={cell}>{s.gpa ?? '—'}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <section className="border bg-card p-5 space-y-4">
        <h2 className="text-2xl font-bold">Top ten students</h2>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr>{['Position','Student','School','Average','Grade'].map(h => <th key={h} className={cell} scope="col">{h}</th>)}</tr></thead>
          <tbody>{summary.top_students.map((s, i) => <tr key={i}><td className={cell}>{s.position}</td><td className={cell}>{s.student_name}</td>
            <td className={cell}>{s.school_name}</td><td className={cell}>{s.average ?? '—'}</td><td className={cell}>{s.grade}</td></tr>)}</tbody>
        </table></div>
      </section>
      <section className="border bg-card p-5 space-y-4">
        <h2 className="text-2xl font-bold">School results</h2>
        <Input aria-label="Search published schools" placeholder="Search school or region" value={search} onChange={e => setSearch(e.target.value)} />
        <label className="block text-sm font-semibold">Choose a school
          <select className="mt-2 block w-full h-11 rounded-md border bg-background px-3" value={school?.school_id ?? ''} onChange={e => chooseSchool(e.target.value)}>
            <option value="">Select a school</option>
            {school && !schools.some(s => s.school_id === school.school_id) && <option value={school.school_id}>{school.school_name}</option>}
            {schools.map(s => <option key={s.school_id} value={s.school_id}>{s.school_name} · {s.region}</option>)}
          </select>
        </label>
        {school && (candidates.isPending ? <p role="status">Loading school results…</p> :
          candidates.isError ? <div role="alert"><p>School results could not be loaded.</p><Button variant="outline" onClick={() => candidates.refetch()}>Retry</Button></div> :
          rows.length ? <>
            <ExamBroadsheet key={`${series}-${school.school_id}-${page}`} candidates={rows} schoolName={school.school_name} region={school.region} series={series} />
            <div className="flex justify-between items-center gap-3">
              <Button variant="outline" disabled={!page} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <span className="text-sm">Page {page + 1}</span>
              <Button variant="outline" disabled={(page + 1) * 500 >= school.candidates} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </> : <p>No published candidates found.</p>)}
      </section>
    </div>
  </div>;
}
