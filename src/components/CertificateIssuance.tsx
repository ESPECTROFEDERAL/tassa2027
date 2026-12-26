import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SERIES } from '@/lib/certificate-pdf';

type CertificateRow = { id: string; student_name: string; school_name: string; series_number: number; revoked_at: string | null };

export default function CertificateIssuance() {
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [series, setSeries] = useState('1');
  const [examDate, setExamDate] = useState('');
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const register = useQuery({
    queryKey: ['admin-participation-certificates'],
    queryFn: async () => {
      const { data, error } = await supabase.from('student_participation_certificates')
        .select('id,student_name,school_name,series_number,revoked_at').order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as CertificateRow[];
    },
  });
  const issue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified || busy) return;
    setBusy(true); setMessage(''); setCode('');
    try {
      const { data, error } = await supabase.rpc('issue_participation_certificate', {
        p_name: name.trim(), p_school: school.trim(), p_series: Number(series), p_exam_date: examDate.trim(),
      });
      if (error || !data) throw new Error('Issue failed');
      setCode(data); setName(''); setSchool(''); setExamDate(''); setVerified(false);
      setMessage('Certificate issued. Share the private code with the student securely.');
      await client.invalidateQueries({ queryKey: ['admin-participation-certificates'] });
    } catch { setMessage('Could not issue the certificate. Check the details and your admin access.'); }
    finally { setBusy(false); }
  };
  const revoke = async (id: string) => {
    if (!window.confirm('Revoke this certificate? Its retrieval code will stop working.')) return;
    const { error } = await supabase.rpc('revoke_participation_certificate', { p_id: id });
    if (error) setMessage('Could not revoke the certificate.');
    else { setMessage('Certificate revoked.'); await client.invalidateQueries({ queryKey: ['admin-participation-certificates'] }); }
  };
  return <section className="mb-8 space-y-5 rounded-lg border bg-card p-5">
    <div><h2 className="text-xl font-bold">Issue student participation certificates</h2>
      <p className="mt-1 text-sm text-muted-foreground">Verify that the student sat the examination before issuing. The private retrieval code is shown once.</p></div>
    <form onSubmit={issue} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="cert-name">Student name</Label><Input id="cert-name" required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="cert-school">School</Label><Input id="cert-school" required minLength={2} maxLength={160} value={school} onChange={e => setSchool(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="cert-series">Examination series</Label><select id="cert-series" className="h-10 w-full rounded-md border bg-background px-3" value={series} onChange={e => setSeries(e.target.value)}>{SERIES.map((s, i) => <option key={s} value={i + 1}>{s}</option>)}</select></div>
      <div className="space-y-2"><Label htmlFor="cert-date">Examination date</Label><Input id="cert-date" required maxLength={100} placeholder="e.g. 12–14 October 2026" value={examDate} onChange={e => setExamDate(e.target.value)} /></div>
      <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" required checked={verified} onChange={e => setVerified(e.target.checked)} className="mt-1" />I have verified this student's individual participation.</label>
      <Button type="submit" disabled={busy || !name.trim() || !school.trim() || !examDate.trim()} className="sm:justify-self-start">{busy ? 'Issuing…' : 'Issue certificate'}</Button>
    </form>
    {message && <p role="status" className="text-sm">{message}</p>}
    {code && <div className="space-y-2 rounded border bg-muted p-3"><Label htmlFor="issued-code">Private retrieval code</Label><Input id="issued-code" readOnly value={code} onFocus={e => e.target.select()} /><Button variant="outline" onClick={() => { setCode(''); setMessage(''); }}>Dismiss code</Button></div>}
    <div><h3 className="mb-3 font-semibold">Recent certificates</h3>
      {register.isPending ? <p>Loading register…</p> : register.isError ? <p role="alert">Register unavailable. <button className="underline" onClick={() => register.refetch()}>Retry</button></p> :
      <div className="divide-y">{register.data?.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><strong>{row.student_name}</strong> · {row.school_name} · Series {row.series_number}</span>{row.revoked_at ? <span>Revoked</span> : <Button size="sm" variant="outline" onClick={() => revoke(row.id)}>Revoke</Button>}</div>)}{!register.data?.length && <p className="text-sm text-muted-foreground">No certificates issued yet.</p>}</div>}
    </div>
  </section>;
}
