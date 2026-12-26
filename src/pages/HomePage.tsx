import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  ArrowRight, BookOpen, CalendarDays, ChevronRight, FileText, GraduationCap,
  Megaphone, School, Search, Trophy, Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useEvents, useNews } from '@/hooks/use-academic-content';
import ExamCountdown from '@/components/ExamCountdown';
import AchievementsSection from '@/components/AchievementsSection';
import LeadershipSection from '@/components/LeadershipSection';
import classroom from '@/assets/tassa-classroom.jpg';
import founder from '@/assets/founder-daudi-manumba.jpg';

const studentLinks = [
  { title: 'Student Portal', description: 'Results, certificates and study materials', to: '/students', icon: GraduationCap },
  { title: 'Exam results', description: 'Find published results by school', to: '/results?view=published', icon: FileText },
  { title: 'Study resources', description: 'Past papers, guides and materials', to: '/resources', icon: BookOpen },
  { title: 'School directory', description: 'Explore registered member schools', to: '/registered-schools', icon: School },
];

const schoolLinks = [
  { title: 'Register a school', to: '/registration' },
  { title: 'Confirm participation', to: '/participation' },
  { title: 'Submit results', to: '/submit-results' },
  { title: 'Check payment status', to: '/payment-status' },
];

function AcademicUpdates() {
  const news = useNews();
  const events = useEvents();
  const today = format(new Date(), 'yyyy-MM-dd');
  const upcoming = (events.data ?? [])
    .filter(e => (e.event_end_date ?? e.event_start_date ?? e.event_date) >= today)
    .slice(0, 3);
  return <section className="border-y border-border bg-card py-10 sm:py-14" aria-labelledby="updates-title">
    <div className="page-shell">
      <div className="mb-7"><p className="section-label mb-2">Academic Secretariat</p><h2 id="updates-title" className="text-3xl sm:text-4xl">News & academic calendar</h2></div>
      <div className="grid gap-7 lg:grid-cols-2 lg:gap-10">
        <div className="border border-border bg-background">
          <div className="flex items-center gap-3 border-b border-border px-5 py-4"><Megaphone className="h-5 w-5 text-primary" aria-hidden="true" /><h3 className="text-xl">Latest announcements</h3></div>
          <div className="px-5">
            {news.isPending ? <p className="py-5 text-sm text-muted-foreground">Loading announcements…</p>
              : news.isError ? <p className="py-5 text-sm text-muted-foreground">Announcements are currently unavailable. <button className="underline" onClick={() => news.refetch()}>Retry</button></p>
              : !news.data.length ? <p className="py-5 text-sm text-muted-foreground">No announcements published yet.</p>
              : news.data.slice(0, 3).map(n => <Link key={n.id} to={`/news#${n.id}`} className="block border-b border-border py-4 last:border-b-0 hover:text-primary">
                <time dateTime={n.created_at} className="text-xs font-semibold text-muted-foreground">{format(parseISO(n.created_at), 'dd MMM yyyy')}</time>
                <h4 className="mt-1 text-lg leading-snug">{n.title}</h4>
              </Link>)}
          </div>
          <div className="border-t border-border px-5 py-3"><Link to="/news" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-primary">All announcements <ArrowRight className="h-4 w-4" /></Link></div>
        </div>
        <div className="border border-border bg-background">
          <div className="flex items-center gap-3 border-b border-border px-5 py-4"><CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" /><h3 className="text-xl">Upcoming events</h3></div>
          <div className="px-5">
            {events.isPending ? <p className="py-5 text-sm text-muted-foreground">Loading events…</p>
              : events.isError ? <p className="py-5 text-sm text-muted-foreground">The calendar is currently unavailable. <button className="underline" onClick={() => events.refetch()}>Retry</button></p>
              : !upcoming.length ? <p className="py-5 text-sm text-muted-foreground">No upcoming events published yet.</p>
              : upcoming.map(e => {
                const date = parseISO(e.event_start_date ?? e.event_date);
                return <Link key={e.id} to="/events" className="flex items-center gap-4 border-b border-border py-4 last:border-b-0 hover:text-primary">
                  <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center bg-primary-light text-primary"><span className="text-xs font-bold uppercase">{format(date, 'MMM')}</span><span className="text-xl font-bold leading-none">{format(date, 'dd')}</span></span>
                  <span><span className="block text-xs font-semibold text-muted-foreground">Series {e.series_number}</span><span className="mt-1 block font-semibold">{e.event_name}</span></span>
                </Link>;
              })}
          </div>
          <div className="border-t border-border px-5 py-3"><Link to="/events" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-primary">Full calendar <ArrowRight className="h-4 w-4" /></Link></div>
        </div>
      </div>
    </div>
  </section>;
}

function SchoolServices() {
  const schools = useQuery({
    queryKey: ['home-public-schools'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_schools');
      if (error) throw error;
      return data ?? [];
    },
  });
  const regions = useMemo(() => {
    const counts = new Map<string, number>();
    (schools.data ?? []).forEach(s => {
      const region = (s.region?.trim() || 'Other regions')
        .toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
      counts.set(region, (counts.get(region) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [schools.data]);
  return <section className="page-shell py-10 sm:py-14" aria-labelledby="schools-title">
    <div className="grid gap-7 lg:grid-cols-[1fr_1fr] lg:gap-10">
      <div>
        <p className="section-label mb-2">For school coordinators</p>
        <h2 id="schools-title" className="text-3xl">School services</h2>
        <p className="mt-2 text-sm text-muted-foreground">Manage your school's examination activities.</p>
        <nav aria-label="School services" className="mt-5 grid gap-2 sm:grid-cols-2">
          {schoolLinks.map(link => <Link key={link.to} to={link.to} className="flex min-h-14 items-center justify-between gap-3 border border-border bg-card px-4 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-light">
            {link.title}<ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>)}
        </nav>
      </div>
      <div className="border border-border bg-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><p className="section-label mb-2">Member schools</p><h2 className="text-2xl">School directory</h2></div><Users className="h-6 w-6 text-primary" aria-hidden="true" /></div>
        {schools.isPending ? <p className="mt-4 text-sm text-muted-foreground">Loading schools…</p>
          : schools.isError ? <p className="mt-4 text-sm text-muted-foreground">Directory unavailable. <button className="underline" onClick={() => schools.refetch()}>Retry</button></p>
          : !schools.data.length ? <p className="mt-4 text-sm text-muted-foreground">No schools are listed yet.</p>
          : <><p className="mt-2 text-sm text-muted-foreground">{schools.data.length} registered {schools.data.length === 1 ? 'school' : 'schools'} across {regions.length} {regions.length === 1 ? 'region' : 'regions'}.</p>
            <div className="mt-4 grid grid-cols-2 gap-x-4">
              {regions.slice(0, 4).map(([region, count]) => <div key={region} className="flex justify-between gap-2 border-t border-border py-2 text-sm"><span className="truncate">{region}</span><span className="text-muted-foreground">{count}</span></div>)}
            </div></>}
        <Button variant="outline" asChild className="mt-4"><Link to="/registered-schools"><Search className="mr-2 h-4 w-4" />Search directory</Link></Button>
      </div>
    </div>
  </section>;
}

export default function HomePage() {
  const [showAchievements, setShowAchievements] = useState(false);
  const [showLeadership, setShowLeadership] = useState(false);
  return <div className="bg-background">
    <section className="page-shell py-5 sm:py-7" aria-labelledby="home-title">
      <div className="grid overflow-hidden rounded-xl bg-footer text-footer-foreground shadow-educational-lg lg:grid-cols-[0.94fr_1.06fr]">
        <div className="relative flex flex-col justify-center overflow-hidden px-6 py-9 sm:px-10 sm:py-12 lg:px-12 lg:py-14">
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -right-24 h-72 w-72 rounded-full border border-brass/20 shadow-[0_0_0_24px_hsl(var(--brass)/0.05),0_0_0_48px_hsl(var(--brass)/0.04),0_0_0_72px_hsl(var(--brass)/0.03)]" />
          <div className="relative">
            <p className="mb-4 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-brass"><span className="h-px w-8 bg-brass" />TASSA · Tanzania</p>
            <h1 id="home-title" className="max-w-xl text-4xl font-bold leading-[1.06] sm:text-5xl xl:text-6xl">Advanced Level Geography</h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-footer-foreground/85 sm:text-lg">Examinations, published results and learning resources from the Tanzania Advanced Socratic Schools Association.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild className="min-h-12 bg-brass px-5 text-brass-foreground hover:bg-brass/90"><Link to="/students">Student Portal <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
              <Button asChild variant="outline" className="min-h-12 border-footer-foreground/40 bg-transparent px-5 text-footer-foreground hover:bg-footer-foreground/10 hover:text-footer-foreground"><Link to="/results?view=published">View results</Link></Button>
            </div>
          </div>
        </div>
        <div className="relative min-h-56 overflow-hidden sm:min-h-72 lg:min-h-[360px]">
          <img src={classroom} alt="Geography students studying a map together in a classroom" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-[75%_center]" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-footer/80 to-transparent px-5 pb-4 pt-10 text-right text-xs font-semibold tracking-wide text-footer-foreground">Advanced Level Geography</div>
        </div>
      </div>
    </section>
    <nav className="page-shell pb-9 sm:pb-12" aria-label="Quick access">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {studentLinks.map(({ title, description, to, icon: Icon }) => <Link key={to} to={to} className="group flex min-h-24 items-start gap-3 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-primary-light">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-light text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-1 font-semibold text-primary">{title}<ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span><span className="mt-1 block text-sm leading-snug text-muted-foreground">{description}</span></span>
        </Link>)}
      </div>
    </nav>
    <div className="page-shell"><ExamCountdown /></div>
    <AcademicUpdates />
    <SchoolServices />
    <section className="border-y border-border bg-secondary/50 py-10 sm:py-12" aria-labelledby="about-title">
      <div className="page-shell grid items-center gap-6 sm:grid-cols-[130px_1fr_auto]">
        <img src={founder} alt="Sir Daudi Musula Manumba, TASSA Co-Founder and Supervisor" loading="lazy" className="h-32 w-28 rounded-lg border border-border object-cover object-top sm:h-36 sm:w-32" />
        <div><p className="section-label mb-2">About the association</p><h2 id="about-title" className="text-2xl sm:text-3xl">Tanzania Advanced Socratic Schools Association</h2><p className="mt-2 text-sm text-muted-foreground">Co-founded by Sir Daudi Musula Manumba to support academic excellence among member schools.</p></div>
        <Button variant="outline" asChild><Link to="/about">About TASSA <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
      </div>
    </section>
    <div className="page-shell py-8">
      <details className="border-b border-border" onToggle={e => setShowAchievements(e.currentTarget.open)}>
        <summary className="flex min-h-14 cursor-pointer items-center gap-3 font-semibold text-primary"><Trophy className="h-5 w-5" aria-hidden="true" />Hall of Excellence</summary>
        {showAchievements && <AchievementsSection />}
      </details>
      <details className="border-b border-border" onToggle={e => setShowLeadership(e.currentTarget.open)}>
        <summary className="flex min-h-14 cursor-pointer items-center gap-3 font-semibold text-primary"><Users className="h-5 w-5" aria-hidden="true" />Association leadership</summary>
        {showLeadership && <LeadershipSection />}
      </details>
    </div>
  </div>;
}
