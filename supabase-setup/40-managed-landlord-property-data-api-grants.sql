-- 40-managed-landlord-property-data-api-grants.sql
-- RLS is the row boundary; these grants make the table available to the
-- authenticated Data API role without exposing it to anonymous callers.
grant select, insert, update, delete on public.managed_landlord_properties to authenticated;
revoke all on public.managed_landlord_properties from anon;
notify pgrst, 'reload schema';
