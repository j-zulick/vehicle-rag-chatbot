BEGIN;

CREATE TABLE public.vehicle_rag_reviewed_passages (
    passage_id text PRIMARY KEY,
    make_id text NOT NULL,
    model_id text NOT NULL,
    series_id text NOT NULL,
    chassis_id text,
    market text NOT NULL CHECK (market ~ '^[a-z]{2}$'),
    model_year integer NOT NULL CHECK (model_year BETWEEN 1900 AND 2100),
    topic text NOT NULL,
    passage jsonb NOT NULL,
    CHECK (passage_id IS NOT DISTINCT FROM passage->>'id'),
    CHECK (make_id IS NOT DISTINCT FROM passage #>> '{scope,makeId}'),
    CHECK (model_id IS NOT DISTINCT FROM passage #>> '{scope,modelId}'),
    CHECK (series_id IS NOT DISTINCT FROM passage #>> '{scope,seriesId}'),
    CHECK (chassis_id IS NOT DISTINCT FROM passage #>> '{scope,chassisId}'),
    CHECK (market IS NOT DISTINCT FROM passage #>> '{scope,market}'),
    CHECK (model_year::text IS NOT DISTINCT FROM passage #>> '{scope,year}'),
    CHECK (topic IS NOT DISTINCT FROM passage->>'topic'),
    CHECK (passage #>> '{review,state}' IS NOT DISTINCT FROM 'reviewed'),
    CHECK (coalesce(passage #>> '{source,kind}', '') IN ('toyota_factory', 'forum_experience'))
);

CREATE INDEX vehicle_rag_reviewed_scope_idx ON public.vehicle_rag_reviewed_passages
    (make_id, model_id, series_id, market, model_year, topic, chassis_id);

ALTER TABLE public.vehicle_rag_reviewed_passages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vehicle_rag_reviewed_passages FROM PUBLIC, anon, authenticated;
-- A deployment owner must separately grant SELECT and a reviewed RLS policy to its read-only reader role.
COMMIT;
