ALTER TABLE public.result_submissions ADD COLUMN school_id uuid REFERENCES public.schools(id), ADD COLUMN revision_number integer NOT NULL DEFAULT 1, ADD COLUMN review_note text;
CREATE INDEX result_submissions_school_series_idx ON public.result_submissions(school_id,series_number,created_at DESC);
CREATE TABLE public.results_series_settings (series_number integer PRIMARY KEY CHECK(series_number BETWEEN 1 AND 8), state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','published')), bands jsonb NOT NULL DEFAULT '[{"grade":"A","min":80,"points":1},{"grade":"B","min":70,"points":2},{"grade":"C","min":60,"points":3},{"grade":"D","min":50,"points":4},{"grade":"E","min":40,"points":5},{"grade":"S","min":35,"points":6},{"grade":"F","min":0,"points":7}]', paper1_weight numeric NOT NULL DEFAULT 50, pass_mark numeric NOT NULL DEFAULT 35, min_candidates integer NOT NULL DEFAULT 1, version integer NOT NULL DEFAULT 1, published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.results_series_settings TO authenticated; GRANT ALL ON public.results_series_settings TO service_role;
ALTER TABLE public.results_series_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY results_settings_admin ON public.results_series_settings FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
INSERT INTO public.results_series_settings(series_number) VALUES (1),(2),(3),(4),(5),(6),(7),(8);
CREATE TABLE public.results_workbooks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),school_id uuid NOT NULL REFERENCES public.schools(id),series_number integer NOT NULL REFERENCES public.results_series_settings(series_number), template_version integer NOT NULL DEFAULT 1, candidate_refs uuid[] NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.results_workbooks TO authenticated; GRANT ALL ON public.results_workbooks TO service_role;
ALTER TABLE public.results_workbooks ENABLE ROW LEVEL SECURITY;
CREATE POLICY results_workbooks_admin ON public.results_workbooks FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE INDEX results_workbooks_school_idx ON public.results_workbooks(school_id,series_number);
CREATE TABLE public.results_candidate_marks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),submission_id uuid NOT NULL REFERENCES public.result_submissions(id) ON DELETE CASCADE,candidate_ref uuid NOT NULL, student_name text NOT NULL,sex text NOT NULL DEFAULT '',geo1 numeric,geo2 numeric, created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(submission_id,candidate_ref));
GRANT SELECT ON public.results_candidate_marks TO authenticated; GRANT ALL ON public.results_candidate_marks TO service_role;
ALTER TABLE public.results_candidate_marks ENABLE ROW LEVEL SECURITY;
CREATE POLICY results_marks_admin ON public.results_candidate_marks FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE INDEX results_marks_submission_idx ON public.results_candidate_marks(submission_id);
CREATE TABLE public.results_published_candidates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),series_number integer NOT NULL REFERENCES public.results_series_settings(series_number), school_id uuid NOT NULL REFERENCES public.schools(id),candidate_ref uuid NOT NULL,student_name text NOT NULL,sex text NOT NULL,geo1 numeric,geo2 numeric,total numeric,average numeric,grade text NOT NULL,points numeric,position bigint,grade_version integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.results_published_candidates TO authenticated; GRANT ALL ON public.results_published_candidates TO service_role;
ALTER TABLE public.results_published_candidates ENABLE ROW LEVEL SECURITY;
CREATE POLICY results_published_admin ON public.results_published_candidates FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE INDEX results_published_series_school_idx ON public.results_published_candidates(series_number,school_id);
CREATE OR REPLACE FUNCTION public.results_require_admin() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF; END $$;
REVOKE ALL ON FUNCTION public.results_require_admin() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.issue_results_workbook(p_school uuid,p_series integer,p_count integer DEFAULT 100) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ DECLARE w public.results_workbooks; cfg public.results_series_settings; BEGIN
IF p_count NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Choose between 1 and 250 candidates'; END IF;
SELECT * INTO cfg FROM public.results_series_settings WHERE series_number=p_series;
IF cfg.series_number IS NULL OR cfg.state <> 'open' OR NOT public.submissions_open() THEN RAISE EXCEPTION 'Submissions are closed for this series'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.schools WHERE id=p_school) THEN RAISE EXCEPTION 'Select a registered school'; END IF;
IF (SELECT count(*) FROM public.results_workbooks WHERE school_id=p_school AND created_at>now()-interval '1 hour')>=30 THEN RAISE EXCEPTION 'Too many templates requested for this school. Try later'; END IF;
INSERT INTO public.results_workbooks(school_id,series_number,candidate_refs) SELECT p_school,p_series,array_agg(gen_random_uuid()) FROM generate_series(1,p_count) RETURNING * INTO w;
RETURN to_jsonb(w) || jsonb_build_object('bands',cfg.bands,'paper1_weight',cfg.paper1_weight); END $$;
REVOKE ALL ON FUNCTION public.issue_results_workbook(uuid,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.issue_results_workbook(uuid,integer,integer) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.submit_results_workbook(p_workbook uuid,p_school uuid,p_series integer,p_rows jsonb,p_teacher text,p_phone text,p_email text DEFAULT NULL,p_notes text DEFAULT NULL,p_file_path text DEFAULT NULL,p_file_name text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ DECLARE w public.results_workbooks; sid uuid; rev integer; r jsonb; ref uuid; g1 numeric; g2 numeric; BEGIN
PERFORM pg_advisory_xact_lock(hashtext(p_school::text||':'||p_series));
PERFORM 1 FROM public.results_series_settings WHERE series_number=p_series AND state='open' FOR UPDATE;
IF NOT FOUND OR NOT public.submissions_open() THEN RAISE EXCEPTION 'Submissions are closed for this series'; END IF;
SELECT * INTO w FROM public.results_workbooks WHERE id=p_workbook AND school_id=p_school AND series_number=p_series AND template_version=1;
IF w.id IS NULL THEN RAISE EXCEPTION 'This template does not match the selected school and series'; END IF;
IF length(trim(p_teacher)) NOT BETWEEN 2 AND 150 OR length(trim(p_phone)) NOT BETWEEN 7 AND 30 OR length(coalesce(p_email,''))>254 OR length(coalesce(p_notes,''))>2000 THEN RAISE EXCEPTION 'Check teacher details and notes'; END IF;
IF jsonb_typeof(p_rows)<>'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Upload 1 to 250 candidates'; END IF;
IF p_file_path IS NOT NULL AND (p_file_path !~ '^[0-9a-f-]{36}\.xlsx$' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='result-submissions' AND name=p_file_path)) THEN RAISE EXCEPTION 'Uploaded workbook not found'; END IF;
IF (SELECT count(*) FROM public.result_submissions WHERE school_id=p_school AND series_number=p_series AND created_at>now()-interval '1 hour') >= 10 THEN RAISE EXCEPTION 'Too many submissions for this school. Try later'; END IF;
FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
ref := (r->>'candidate_ref')::uuid;
IF ref IS NULL OR NOT(ref=ANY(w.candidate_refs)) THEN RAISE EXCEPTION 'Invalid candidate reference'; END IF;
IF length(trim(coalesce(r->>'student_name',''))) NOT BETWEEN 2 AND 150 OR coalesce(r->>'sex','') NOT IN ('','F','M') THEN RAISE EXCEPTION 'Check candidate name and sex'; END IF;
g1 := (r->>'geo1')::numeric; g2 := (r->>'geo2')::numeric;
IF (g1 IS NULL)<>(g2 IS NULL) THEN RAISE EXCEPTION 'Enter both paper marks, or leave both blank for absence'; END IF;
IF g1<0 OR g1>100 OR g2<0 OR g2>100 OR g1::text IN ('NaN','Infinity','-Infinity') OR g2::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Marks must be numeric and between 0 and 100'; END IF;
END LOOP;
IF (SELECT count(DISTINCT value->>'candidate_ref') FROM jsonb_array_elements(p_rows))<>jsonb_array_length(p_rows) THEN RAISE EXCEPTION 'Duplicate candidate reference'; END IF;
SELECT coalesce(max(revision_number),0)+1 INTO rev FROM public.result_submissions WHERE school_id=p_school AND series_number=p_series;
INSERT INTO public.result_submissions(school_id,school_name,series_number,teacher_name,teacher_phone,teacher_email,notes,file_url,file_name,source,status,revision_number) SELECT p_school,school_name,p_series,trim(p_teacher),trim(p_phone),nullif(trim(p_email),''),p_notes,p_file_path,left(p_file_name,200),'structured','pending',rev FROM public.schools WHERE id=p_school RETURNING id INTO sid;
INSERT INTO public.results_candidate_marks(submission_id,candidate_ref,student_name,sex,geo1,geo2) SELECT sid,(value->>'candidate_ref')::uuid,upper(trim(value->>'student_name')),coalesce(value->>'sex',''),(value->>'geo1')::numeric,(value->>'geo2')::numeric FROM jsonb_array_elements(p_rows);
RETURN jsonb_build_object('id',sid,'revision',rev,'candidates',jsonb_array_length(p_rows)); END $$;
REVOKE ALL ON FUNCTION public.submit_results_workbook(uuid,uuid,integer,jsonb,text,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_results_workbook(uuid,uuid,integer,jsonb,text,text,text,text,text,text) TO anon,authenticated;
-- Public submission writes must use the validating transaction, never direct table writes.
DROP POLICY "Anyone can submit results when open" ON public.result_submissions;
DROP POLICY "Anyone can add result rows while submissions are open" ON public.result_submission_rows;
CREATE POLICY results_submission_admin_insert ON public.result_submissions FOR INSERT TO authenticated WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE POLICY results_legacy_rows_admin_insert ON public.result_submission_rows FOR INSERT TO authenticated WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.results_submission_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
IF EXISTS(SELECT 1 FROM public.results_series_settings WHERE series_number=OLD.series_number AND state='published') THEN RAISE EXCEPTION 'Reopen the series before changing published submissions'; END IF;
IF TG_OP='UPDATE' AND NEW.status='approved' AND NEW.source='structured' THEN
PERFORM pg_advisory_xact_lock(hashtext(NEW.school_id::text||':'||NEW.series_number));
IF EXISTS(SELECT 1 FROM public.result_submissions WHERE school_id=NEW.school_id AND series_number=NEW.series_number AND revision_number>NEW.revision_number AND source='structured') THEN RAISE EXCEPTION 'Review the newest revision instead'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.results_candidate_marks WHERE submission_id=NEW.id) THEN RAISE EXCEPTION 'This submission has no validated candidate marks'; END IF;
END IF;
IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END $$;
CREATE TRIGGER results_submission_guard BEFORE UPDATE OR DELETE ON public.result_submissions FOR EACH ROW EXECUTE FUNCTION public.results_submission_guard();
CREATE OR REPLACE FUNCTION public.review_results_submission(p_id uuid,p_status text,p_note text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
PERFORM public.results_require_admin();
IF p_status NOT IN ('pending','approved','correction_required') THEN RAISE EXCEPTION 'Invalid review status'; END IF;
IF p_status='correction_required' AND length(trim(coalesce(p_note,'')))<3 THEN RAISE EXCEPTION 'Add a correction note'; END IF;
IF length(coalesce(p_note,''))>2000 THEN RAISE EXCEPTION 'Correction note is too long'; END IF;
UPDATE public.result_submissions SET status=p_status,review_note=p_note,reviewed_at=now(),reviewed_by=auth.uid() WHERE id=p_id;
IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found'; END IF; END $$;
REVOKE ALL ON FUNCTION public.review_results_submission(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_results_submission(uuid,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.configure_results_series(p_series integer,p_bands jsonb,p_weight numeric,p_pass numeric,p_min integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b jsonb; BEGIN
PERFORM public.results_require_admin();
PERFORM 1 FROM public.results_series_settings WHERE series_number=p_series AND state='open' FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Reopen the series before changing grading'; END IF;
IF p_weight IS NULL OR p_weight<0 OR p_weight>100 OR p_pass IS NULL OR p_pass<0 OR p_pass>100 OR p_min IS NULL OR p_min<1 OR p_min>100000 THEN RAISE EXCEPTION 'Invalid weights, pass mark or candidate minimum'; END IF;
IF jsonb_typeof(p_bands)<>'array' OR jsonb_array_length(p_bands)<>7 THEN RAISE EXCEPTION 'Configure all seven grades'; END IF;
FOR b IN SELECT value FROM jsonb_array_elements(p_bands) LOOP
IF b->>'grade' NOT IN ('A','B','C','D','E','S','F') OR (b->>'min')::numeric NOT BETWEEN 0 AND 100 OR (b->>'points')::numeric NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Invalid grade band'; END IF;
END LOOP;
IF (SELECT count(DISTINCT value->>'grade') FROM jsonb_array_elements(p_bands))<>7 OR (SELECT count(DISTINCT (value->>'min')::numeric) FROM jsonb_array_elements(p_bands))<>7 OR (SELECT min((value->>'min')::numeric) FROM jsonb_array_elements(p_bands))<>0 THEN RAISE EXCEPTION 'Grade thresholds must be unique and cover zero through 100'; END IF;
UPDATE public.results_series_settings SET bands=p_bands,paper1_weight=p_weight,pass_mark=p_pass,min_candidates=p_min,version=version+1,updated_at=now() WHERE series_number=p_series; END $$;
REVOKE ALL ON FUNCTION public.configure_results_series(integer,jsonb,numeric,numeric,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.configure_results_series(integer,jsonb,numeric,numeric,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.results_calculated_rows(p_series integer) RETURNS TABLE(id uuid,submission_id uuid,school_id uuid,school_name text,region text,student_name text,sex text,geo1 numeric,geo2 numeric,total numeric,average numeric,grade text,points numeric,status text,revision integer,candidate_ref uuid,"position" bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH chosen AS (SELECT DISTINCT ON(s.school_id) s.* FROM public.result_submissions s WHERE s.series_number=p_series AND s.school_id IS NOT NULL AND s.source='structured' ORDER BY s.school_id,(s.status='approved') DESC,s.revision_number DESC,s.created_at DESC), raw AS (
SELECT m.id,m.submission_id,s.school_id,sc.school_name,sc.region,m.student_name,m.sex,m.geo1,m.geo2,m.geo1+m.geo2 AS total, CASE WHEN m.geo1 IS NULL OR m.geo2 IS NULL THEN NULL ELSE round((m.geo1*c.paper1_weight+m.geo2*(100-c.paper1_weight))/100,2) END AS average,s.status,s.revision_number AS revision,m.candidate_ref,c.bands FROM chosen s JOIN public.results_candidate_marks m ON m.submission_id=s.id JOIN public.schools sc ON sc.id=s.school_id JOIN public.results_series_settings c ON c.series_number=s.series_number), graded AS (
SELECT r.*, coalesce(b.value->>'grade','ABS') grade,(b.value->>'points')::numeric points FROM raw r LEFT JOIN LATERAL (SELECT value FROM jsonb_array_elements(r.bands) WHERE (value->>'min')::numeric<=r.average ORDER BY (value->>'min')::numeric DESC LIMIT 1) b ON true), ranked AS (
SELECT g.id,rank() OVER(ORDER BY g.average DESC) position FROM graded g WHERE g.status='approved' AND g.average IS NOT NULL)
SELECT g.id,g.submission_id,g.school_id,g.school_name,g.region,g.student_name,g.sex,g.geo1,g.geo2,g.total,g.average,g.grade,g.points,g.status,g.revision,g.candidate_ref,k.position FROM graded g LEFT JOIN ranked k ON k.id=g.id;
$$;
REVOKE ALL ON FUNCTION public.results_calculated_rows(integer) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.get_results_workspace(p_series integer,p_school uuid DEFAULT NULL,p_search text DEFAULT '',p_status text DEFAULT 'all',p_page integer DEFAULT 0,p_size integer DEFAULT 50) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ DECLARE output jsonb; BEGIN
PERFORM public.results_require_admin();
IF p_page<0 OR p_size NOT BETWEEN 1 AND 500 OR length(p_search)>150 OR p_status NOT IN ('all','approved','pending','correction_required') THEN RAISE EXCEPTION 'Invalid filters'; END IF;
WITH rows AS MATERIALIZED(SELECT * FROM public.results_calculated_rows(p_series)), filtered AS(SELECT * FROM rows WHERE (p_school IS NULL OR school_id=p_school) AND (p_status='all' OR status=p_status) AND (p_search='' OR student_name ILIKE '%'||p_search||'%' OR school_name ILIKE '%'||p_search||'%')), page AS(SELECT * FROM filtered ORDER BY school_name,position NULLS LAST,student_name,id LIMIT p_size OFFSET p_page*p_size), schools AS(
SELECT school_id,school_name,region,count(*) candidates,count(average) sat,count(*)-count(average) absent,round(avg(average),2) average,round(avg(points),4) gpa,round(100.0*count(*) FILTER(WHERE average>=c.pass_mark)/nullif(count(average),0),2) pass_rate,count(*) FILTER(WHERE grade='A') a_count,count(*) FILTER(WHERE grade='F') f_count FROM rows CROSS JOIN public.results_series_settings c WHERE c.series_number=p_series AND rows.status='approved' GROUP BY school_id,school_name,region), ranked_schools AS(SELECT *,CASE WHEN sat>=(SELECT min_candidates FROM public.results_series_settings WHERE series_number=p_series) THEN rank() OVER(ORDER BY CASE WHEN sat>=(SELECT min_candidates FROM public.results_series_settings WHERE series_number=p_series) THEN gpa END ASC NULLS LAST,average DESC) END AS position FROM schools), latest AS(SELECT DISTINCT ON(school_id) status FROM public.result_submissions WHERE school_id IS NOT NULL AND series_number=p_series AND source='structured' ORDER BY school_id,revision_number DESC)
SELECT jsonb_build_object('rows',coalesce((SELECT jsonb_agg(to_jsonb(page)) FROM page),'[]'::jsonb),'total',(SELECT count(*) FROM filtered),'summary',jsonb_build_object('schools',(SELECT count(*) FROM latest),'approved_schools',(SELECT count(*) FROM schools),'pending',(SELECT count(*) FROM latest WHERE status='pending'),'corrections',(SELECT count(*) FROM latest WHERE status='correction_required'),'candidates',(SELECT count(*) FROM rows WHERE status='approved'),'sat',(SELECT count(average) FROM rows WHERE status='approved'),'absent',(SELECT count(*) FROM rows WHERE status='approved' AND average IS NULL),'average',(SELECT round(avg(average),2) FROM rows WHERE status='approved'),'pass_rate',(SELECT round(100.0*count(*) FILTER(WHERE average>=c.pass_mark)/nullif(count(average),0),2) FROM rows CROSS JOIN public.results_series_settings c WHERE c.series_number=p_series AND rows.status='approved')),'grades',coalesce((SELECT jsonb_agg(x) FROM(SELECT grade,count(*) count FROM rows WHERE status='approved' GROUP BY grade ORDER BY grade)x),'[]'::jsonb),'top_students',coalesce((SELECT jsonb_agg(x) FROM(SELECT * FROM rows WHERE status='approved' AND position<=10 ORDER BY position,student_name,id)x),'[]'::jsonb),'schools',coalesce((SELECT jsonb_agg(to_jsonb(ranked_schools) ORDER BY position NULLS LAST,school_name) FROM ranked_schools),'[]'::jsonb)) INTO output;
RETURN output; END $$;
REVOKE ALL ON FUNCTION public.get_results_workspace(integer,uuid,text,text,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_results_workspace(integer,uuid,text,text,integer,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.publish_results_series(p_series integer,p_reopen boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE cfg public.results_series_settings; BEGIN
PERFORM public.results_require_admin(); SELECT * INTO cfg FROM public.results_series_settings WHERE series_number=p_series FOR UPDATE;
IF cfg.series_number IS NULL THEN RAISE EXCEPTION 'Series not found'; END IF;
IF p_reopen THEN UPDATE public.results_series_settings SET state='open',updated_at=now() WHERE series_number=p_series; RETURN; END IF;
IF cfg.state='published' THEN RETURN; END IF;
IF NOT EXISTS(SELECT 1 FROM public.results_calculated_rows(p_series) WHERE status='approved') THEN RAISE EXCEPTION 'Approve validated submissions before publishing'; END IF;
IF EXISTS(SELECT 1 FROM(SELECT DISTINCT ON(school_id) status FROM public.result_submissions WHERE series_number=p_series AND source='structured' ORDER BY school_id,revision_number DESC)s WHERE status<>'approved') THEN RAISE EXCEPTION 'Review all latest submissions before publishing'; END IF;
DELETE FROM public.results_published_candidates WHERE series_number=p_series;
INSERT INTO public.results_published_candidates(series_number,school_id,candidate_ref,student_name,sex,geo1,geo2,total,average,grade,points,position,grade_version) SELECT p_series,school_id,candidate_ref,student_name,sex,geo1,geo2,total,average,grade,points,position,cfg.version FROM public.results_calculated_rows(p_series) WHERE status='approved';
UPDATE public.results_series_settings SET state='published',published_at=now(),updated_at=now() WHERE series_number=p_series; END $$;
REVOKE ALL ON FUNCTION public.publish_results_series(integer,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.publish_results_series(integer,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.get_published_results_summary(p_series integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH rows AS(SELECT p.*,s.school_name,s.region FROM public.results_published_candidates p JOIN public.schools s ON s.id=p.school_id JOIN public.results_series_settings c ON c.series_number=p.series_number AND c.state='published' WHERE p.series_number=p_series), schools AS(SELECT school_id,school_name,region,count(*) candidates,count(average) sat,count(*)-count(average) absent,round(avg(average),2) average,round(avg(points),4) gpa FROM rows GROUP BY school_id,school_name,region)
SELECT jsonb_build_object('published',EXISTS(SELECT 1 FROM public.results_series_settings WHERE series_number=p_series AND state='published'),'schools',coalesce((SELECT jsonb_agg(x ORDER BY gpa,average DESC,school_name) FROM schools x),'[]'::jsonb),'top_students',coalesce((SELECT jsonb_agg(x) FROM(SELECT student_name,school_name,region,average,grade,position FROM rows WHERE position<=10 ORDER BY position,student_name)x),'[]'::jsonb)); $$;
REVOKE ALL ON FUNCTION public.get_published_results_summary(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_published_results_summary(integer) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.get_published_school_candidates(p_series integer,p_school uuid,p_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF p_page<0 THEN RAISE EXCEPTION 'Invalid page'; END IF;
RETURN (SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM(SELECT p.student_name,p.sex,p.geo1,p.geo2,p.total,p.average,p.grade,p.position FROM public.results_published_candidates p JOIN public.results_series_settings c ON c.series_number=p.series_number AND c.state='published' WHERE p.series_number=p_series AND p.school_id=p_school ORDER BY p.position NULLS LAST,p.student_name,p.id LIMIT 500 OFFSET p_page*500)x); END $$;
REVOKE ALL ON FUNCTION public.get_published_school_candidates(integer,uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_published_school_candidates(integer,uuid,integer) TO anon,authenticated;