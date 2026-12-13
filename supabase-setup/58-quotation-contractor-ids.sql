-- Preserve the contractor selection contract used by the quotations API.
-- The old parallel migration added this column only conditionally; the live
-- Supabase schema was missing it, so add it explicitly here.
ALTER TABLE public.quotations
  ADD COLUMN IF NOT EXISTS contractor_ids uuid[];
