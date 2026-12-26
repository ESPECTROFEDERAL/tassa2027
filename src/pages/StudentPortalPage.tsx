import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Download, FileText, GraduationCap, Megaphone, Search, ShoppingBag } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { buildPdf } from '@/lib/certificate-pdf';
import { useNews } from '@/hooks/use-academic-content';

type School = { id: string; school_name: string; region: string; district?: string };
type Certificate = { reference_id: string; student_name: string; school_name: string; series_number: number; exam_date: string; issue_date: string };
const library = 'https://tassa-geo-ematerials-irs3.vercel.app';

export default function StudentPortalPage() {
  const [search, setSearch] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [series, setSeries] = useState('6');
  const [code, setCode] = useState('');
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const schools = useQuery({
    queryKey: ['student-portal-schools'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_schools');
      if (error) throw error;
      return (data ?? []) as School[];
    },
  });
  const news = useNews();
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (schools.data ?? []).filter(s => !q || `${s.school_name} ${s.region} ${s.district ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => a.school_name.localeCompare(b.school_name)).slice(0, 50);
  }, [schools.data, search]);
  const selected = schools.data?.find(s => s.id === schoolId);
  const resultsParams = selected ? new URLSearchParams({ view: 'published', series, region: selected.region.trim().toUpperCase(), school: selected.id }) : null;
  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCertificate(null); setStatus('');
    const normalized = code.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(normalized)) { setStatus('Enter the full private code supplied by TASSA.'); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('get_participation_certificate', { p_code: normalized });
      if (error) throw error;
      if (!data?.[0]) setStatus('No active certificate matches this code. Check the code or contact TASSA.');
      else { setCertificate(data[0] as Certificate); setStatus('Certificate found.'); }
    } catch { setStatus('Certificate lookup is unavailable. Please try again later.'); }
    finally { setBusy(false); }
  };
  const download = async () => {
    if (!certificate) return;
    const pdf = buildPdf('student', 5, certificate.school_name, certificate.student_name, `Series ${certificate.series_number}`, certificate.issue_date, certificate.exam_date, null);
    pdf.text(`Reference: ${certificate.reference_id}`, 148.5, 194, { align: 'center' });
    pdf.save(`TASSA-Participation-Series-${certificate.series_number}.pdf`);
  };
  return <div>
    <header className="page-heading"><div className="page-shell">
      <p className="section-label mb-3">For students</p>
      <h1 className="text-3xl font-bold sm:text-4xl">Student Portal</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">Find your school's examination results, explore study materials, retrieve your participation certificate and read TASSA announcements.</p>
    </div></header>
    <div className="page-shell space-y-10 py-8 sm:py-10">
      <nav aria-label="Student portal sections" className="flex flex-wrap gap-2">
        {[['#results', 'School results'], ['#resources', 'Study resources'], ['#certificates', 'Certificates'], ['#announcements', 'Announcements']].map(([href, title]) =>
          <Button key={href} variant="outline" asChild><a href={href}>{title}</a></Button>)}
      </nav>
      <section id="results" className="scroll-mt-36 space-y-4 border border-border bg-card p-5 sm:p-6">
        <h2 className="flex items-center gap-3 text-2xl font-bold text-primary"><GraduationCap aria-hidden="true" /> School results</h2>
        <p className="text-sm text-muted-foreground">Choose an examination series and find your school to view its published results.</p>
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_1.5fr]">
          <div className="space-y-2"><Label htmlFor="portal-series">Series</Label><select id="portal-series" className="h-10 w-full rounded-md border bg-background px-3" value={series} onChange={e => setSeries(e.target.value)}>{Array.from({ length: 8 }, (_, i) => <option key={i + 1} value={i + 1}>Series {i + 1}</option>)}</select></div>
          <div className="space-y-2"><Label htmlFor="portal-search">Search schools</Label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="portal-search" className="pl-9" placeholder="School or region" value={search} onChange={e => { setSearch(e.target.value); setSchoolId(''); }} /></div></div>
          <div className="space-y-2"><Label htmlFor="portal-school">School</Label><select id="portal-school" className="h-10 w-full rounded-md border bg-background px-3" value={schoolId} onChange={e => setSchoolId(e.target.value)} disabled={schools.isPending || schools.isError}><option value="">Select a school</option>{matches.map(s => <option key={s.id} value={s.id}>{s.school_name} · {s.region}</option>)}</select></div>
        </div>
        {schools.isError && <p role="alert">Schools could not be loaded. <button className="underline" onClick={() => schools.refetch()}>Retry</button></p>}
        {!schools.isPending && !schools.isError && !matches.length && <p className="text-sm text-muted-foreground">No matching schools. Try another search.</p>}
        {matches.length === 50 && <p className="text-sm text-muted-foreground">Showing up to 50 schools. Search to narrow the list.</p>}
        {resultsParams ? <Button asChild><Link to={`/results?${resultsParams.toString()}`}>View school results</Link></Button> : <Button disabled>View school results</Button>}
      </section>
      <section id="resources" className="scroll-mt-36 space-y-4">
        <h2 className="text-2xl font-bold text-primary">Study resources</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <article className="space-y-3 border border-border bg-card p-5"><ShoppingBag className="text-primary" /><h3 className="text-lg font-semibold">Buy learning materials</h3><p className="text-sm text-muted-foreground">Browse published books and study materials. Paid orders are arranged with TASSA through WhatsApp.</p><Button asChild><Link to="/store">Open materials store</Link></Button></article>
          <article className="space-y-3 border border-border bg-card p-5"><BookOpen className="text-primary" /><h3 className="text-lg font-semibold">Past papers & marking guides</h3><p className="text-sm text-muted-foreground">Visit the existing Geography paper library for previous examinations and marking guides.</p><Button variant="outline" asChild><a href={library} target="_blank" rel="noopener noreferrer">Open past papers library ↗</a></Button></article>
        </div>
      </section>
      <section id="certificates" className="scroll-mt-36 space-y-4 border border-border bg-card p-5 sm:p-6">
        <h2 className="flex items-center gap-3 text-2xl font-bold text-primary"><FileText aria-hidden="true" /> Participation certificates</h2>
        <p className="text-sm text-muted-foreground">For each series you participated in, ask your school or TASSA for the private code issued to you. Keep it private.</p>
        <form onSubmit={lookup} className="flex flex-col items-start gap-3 sm:flex-row sm:items-end">
          <div className="w-full max-w-lg space-y-2"><Label htmlFor="certificate-code">Private certificate code</Label><Input id="certificate-code" disabled={busy} autoComplete="off" spellCheck={false} maxLength={64} value={code} onChange={e => { setCode(e.target.value); setCertificate(null); setStatus(''); }} required /></div>
          <Button type="submit" disabled={busy || !code.trim()}>{busy ? 'Checking…' : 'Find certificate'}</Button>
        </form>
        {status && <p role="status" className="text-sm">{status}</p>}
        {certificate && <div className="space-y-3 border bg-muted p-4"><p className="font-semibold">{certificate.student_name} · Series {certificate.series_number}</p><p className="text-sm">{certificate.school_name} · Examination date {certificate.exam_date}</p><Button onClick={download}><Download className="mr-2 h-4 w-4" />Download PDF</Button></div>}
      </section>
      <section id="announcements" className="scroll-mt-36 space-y-4 border border-border bg-card p-5 sm:p-6">
        <h2 className="flex items-center gap-3 text-2xl font-bold text-primary"><Megaphone aria-hidden="true" /> Announcements</h2>
        {news.isPending ? <p role="status">Loading announcements…</p> : news.isError ? <p role="alert">Announcements could not be loaded. <button className="underline" onClick={() => news.refetch()}>Retry</button></p> :
          !news.data.length ? <p className="text-muted-foreground">No announcements have been published yet.</p> :
          <ul className="divide-y">{news.data.slice(0, 5).map(item => <li key={item.id} className="py-3"><Link className="font-semibold text-primary underline underline-offset-4" to={`/news#${item.id}`}>{item.title}</Link><p className="mt-1 text-xs text-muted-foreground">{new Date(item.created_at).toLocaleDateString('en-GB')}</p></li>)}</ul>}
        <Button variant="outline" asChild><Link to="/news">All circulars & notices</Link></Button>
      </section>
    </div>
  </div>;
}
