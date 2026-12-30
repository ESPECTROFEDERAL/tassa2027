REVOKE ALL ON FUNCTION public.configure_results_series(integer,jsonb,numeric,numeric,integer),public.get_results_workspace(integer,uuid,text,text,integer,integer),public.publish_results_series(integer,boolean),public.review_results_submission(uuid,text,text) FROM anon;
REVOKE ALL ON FUNCTION public.results_submission_guard() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.configure_results_series(p_series integer,p_bands jsonb,p_weight numeric,p_pass numeric,p_min integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE b jsonb; BEGIN
PERFORM public.results_require_admin();
PERFORM 1 FROM public.results_series_settings WHERE series_number=p_series AND state='open' FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Reopen the series before changing grading'; END IF;
IF p_weight IS NULL OR p_weight NOT BETWEEN 0 AND 100 OR p_pass IS NULL OR p_pass NOT BETWEEN 0 AND 100 OR p_min IS NULL OR p_min NOT BETWEEN 1 AND 100000 THEN RAISE EXCEPTION 'Invalid weights, pass mark or candidate minimum'; END IF;
IF p_bands IS NULL OR jsonb_typeof(p_bands)<>'array' OR jsonb_array_length(p_bands)<>7 THEN RAISE EXCEPTION 'Configure all seven grades'; END IF;
FOR b IN SELECT value FROM jsonb_array_elements(p_bands) LOOP
IF b->>'grade' IS NULL OR b->>'grade' NOT IN ('A','B','C','D','E','S','F') OR b->>'min' IS NULL OR (b->>'min')::numeric NOT BETWEEN 0 AND 100 OR b->>'points' IS NULL OR (b->>'points')::numeric NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Invalid grade band'; END IF;
END LOOP;
IF (SELECT count(DISTINCT value->>'grade') FROM jsonb_array_elements(p_bands))<>7 OR (SELECT count(DISTINCT (value->>'min')::numeric) FROM jsonb_array_elements(p_bands))<>7 OR (SELECT min((value->>'min')::numeric) FROM jsonb_array_elements(p_bands))<>0 THEN RAISE EXCEPTION 'Grade thresholds must be unique and cover zero through 100'; END IF;
UPDATE public.results_series_settings SET bands=p_bands,paper1_weight=p_weight,pass_mark=p_pass,min_candidates=p_min,version=version+1,updated_at=now() WHERE series_number=p_series; END $$;
REVOKE ALL ON FUNCTION public.configure_results_series(integer,jsonb,numeric,numeric,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.configure_results_series(integer,jsonb,numeric,numeric,integer) TO authenticated;