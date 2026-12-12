-- 47-restrict-anonymous-company-membership-rpcs.sql
-- These membership helpers accept explicit user IDs and are used by
-- authenticated workspace policies. Anonymous callers must not be able to
-- probe company membership or roles.

revoke all on function public.company_role(uuid, uuid) from public, anon;
grant execute on function public.company_role(uuid, uuid) to authenticated, service_role;

revoke all on function public.is_company_admin(uuid, uuid) from public, anon;
grant execute on function public.is_company_admin(uuid, uuid) to authenticated, service_role;

revoke all on function public.is_company_member(uuid, uuid) from public, anon;
grant execute on function public.is_company_member(uuid, uuid) to authenticated, service_role;

revoke all on function public.is_company_member(uuid) from public, anon;
grant execute on function public.is_company_member(uuid) to authenticated, service_role;

revoke all on function public.is_company_member_current(uuid) from public, anon;
grant execute on function public.is_company_member_current(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
