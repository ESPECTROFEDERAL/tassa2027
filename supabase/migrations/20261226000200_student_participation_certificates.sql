-- Certificates are issued only after staff verify individual participation.
-- Students receive a high-entropy retrieval code from the issuing staff member.
create table public.student_participation_certificates (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  student_name text not null check (char_length(student_name) between 2 and 120),
  school_name text not null check (char_length(school_name) between 2 and 160),
  series_number integer not null check (series_number between 1 and 8),
  exam_date text not null check (char_length(exam_date) between 1 and 100),
  issue_date date not null default current_date,
  issued_by uuid not null references auth.users(id),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.student_participation_certificates enable row level security;
revoke all on public.student_participation_certificates from anon, authenticated;
grant select on public.student_participation_certificates to authenticated;
create policy "Admins read certificate register" on public.student_participation_certificates
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));

create function public.issue_participation_certificate(
  p_name text, p_school text, p_series integer, p_exam_date text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admin access required';
  end if;
  insert into public.student_participation_certificates
    (code_hash, student_name, school_name, series_number, exam_date, issued_by)
  values (encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), trim(p_name),
    trim(p_school), p_series, trim(p_exam_date), auth.uid());
  return v_code;
end;
$$;

create function public.get_participation_certificate(p_code text)
returns table (reference_id uuid, student_name text, school_name text,
  series_number integer, exam_date text, issue_date date)
language sql stable security definer set search_path = '' as $$
  select c.id, c.student_name, c.school_name, c.series_number, c.exam_date, c.issue_date
  from public.student_participation_certificates c
  where p_code ~ '^[0-9a-f]{64}$'
    and c.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex')
    and c.revoked_at is null;
$$;

create function public.revoke_participation_certificate(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admin access required';
  end if;
  update public.student_participation_certificates set revoked_at = now()
    where id = p_id and revoked_at is null;
end;
$$;
revoke all on function public.issue_participation_certificate(text,text,integer,text) from public, anon;
revoke all on function public.get_participation_certificate(text) from public;
revoke all on function public.revoke_participation_certificate(uuid) from public, anon;
grant execute on function public.issue_participation_certificate(text,text,integer,text) to authenticated;
grant execute on function public.get_participation_certificate(text) to anon, authenticated;
grant execute on function public.revoke_participation_certificate(uuid) to authenticated;
