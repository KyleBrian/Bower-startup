-- Public intake tables used by Bower's contact, newsletter, pricing,
-- enterprise, support and roadmap endpoints. These endpoints write through
-- the server-only Supabase service client; browser roles receive no table grants.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  source text,
  referrer text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_subscribers_email_idx
  ON public.newsletter_subscribers (email);

CREATE TABLE IF NOT EXISTS public.contact_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'contact'
    CHECK (kind IN ('contact', 'pricing_lead', 'enterprise_lead')),
  first_name text,
  last_name text,
  email text NOT NULL,
  company text,
  topic text,
  message text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contact_submissions_kind_idx
  ON public.contact_submissions (kind, created_at DESC);
CREATE INDEX IF NOT EXISTS contact_submissions_email_idx
  ON public.contact_submissions (lower(email));

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  reference text NOT NULL,
  subject text NOT NULL,
  category text NOT NULL CHECK (category IN ('bug', 'billing', 'question', 'feature')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS support_tickets_reference_idx
  ON public.support_tickets (reference);
CREATE INDEX IF NOT EXISTS support_tickets_user_idx
  ON public.support_tickets (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  title text NOT NULL,
  body text,
  email text,
  reference text,
  votes integer NOT NULL DEFAULT 0 CHECK (votes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS customer_requests_slug_idx
  ON public.customer_requests (slug);
CREATE INDEX IF NOT EXISTS customer_requests_votes_idx
  ON public.customer_requests (votes DESC);

CREATE TABLE IF NOT EXISTS public.customer_request_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  voter_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS customer_request_votes_unique_idx
  ON public.customer_request_votes (slug, voter_hash);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_request_votes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.newsletter_subscribers,
  public.contact_submissions,
  public.support_tickets,
  public.customer_requests,
  public.customer_request_votes
FROM anon, authenticated;

GRANT ALL ON TABLE
  public.newsletter_subscribers,
  public.contact_submissions,
  public.support_tickets,
  public.customer_requests,
  public.customer_request_votes
TO service_role;
