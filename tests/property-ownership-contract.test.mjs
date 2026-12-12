import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8")

test("property relationship persistence is Firebase-identity aware and transaction-scoped", () => {
  const migration = read("../supabase-setup/34-property-relationship-access-and-atomic-replacement.sql")
  const managementMigration = read("../supabase-setup/36-save-property-management-transaction.sql")
  const contactMigration = read("../supabase-setup/42-workspace-safe-property-contact-resolution.sql")
  const ownerMigration = read("../supabase-setup/45-require-legal-owner-on-property-save.sql")
  const accessMigration = read("../supabase-setup/46-private-property-access-predicate.sql")
  const permissionsMigration = read("../supabase-setup/47-restrict-anonymous-company-membership-rpcs.sql")
  const recursionMigration = read("../supabase-setup/48-break-contact-property-rls-recursion.sql")
  const generatedRentMigration = read("../supabase-setup/49-respect-generated-monthly-rent-column.sql")
  assert.match(migration, /security invoker/i)
  assert.match(migration, /private\.current_bower_user_id\(\)/)
  assert.match(migration, /ownership_shares_must_total_exactly_100/)
  assert.match(managementMigration, /company_admin_or_manager_required/)
  assert.match(managementMigration, /managing_agent_must_be_an_active_company_member/)
  assert.match(managementMigration, /assigned_member_must_be_an_active_company_member/)
  assert.match(contactMigration, /when 'owner' then 'owner' when 'agent' then 'agent' else 'other' end/)
  assert.match(ownerMigration, /property_requires_at_least_one_legal_owner/)
  assert.match(accessMigration, /create or replace function public\.can_access_property[\s\S]*?security invoker/i)
  assert.match(permissionsMigration, /revoke all on function public\.is_company_member\(uuid, uuid\) from public, anon/i)
  assert.doesNotMatch(contactMigration, /insert into public\.contacts\s*\([\s\S]{0,180}?\brole\b[\s\S]{0,80}?values\s*\([\s\S]{0,120}?v_role/i)
})

test("managed landlords remain the company CRM identity and every owner is linked to the property", () => {
  const migration = read("../supabase-setup/38-managed-landlord-identity-and-property-portfolio.sql")
  assert.match(migration, /managed_landlords\s+add column if not exists contact_id/)
  assert.match(migration, /create table if not exists public\.managed_landlord_properties/)
  assert.match(migration, /unique \(landlord_id, property_id\)/)
  assert.match(migration, /property_party_role_id/)
  assert.match(migration, /insert into public\.managed_landlords/)
  assert.match(migration, /insert into public\.managed_landlord_properties/)
  assert.match(migration, /managed_landlords_channel/)
  assert.match(migration, /company_role\(company_id, private\.current_bower_user_id\(\)\) in \('admin','manager'\)/)
})

test("property API uses validated database transactions rather than direct role inserts", () => {
  const createRoute = read("../app/api/properties/route.ts")
  const updateRoute = read("../app/api/properties/[id]/route.ts")
  assert.match(createRoute, /save_property_management/)
  assert.match(updateRoute, /update_property_with_management/)
  assert.doesNotMatch(createRoute, /from\(["']property_party_roles["']\)\.insert/)
  assert.match(updateRoute, /ownership_relationships/)
})

test("property form supports co-owners and enforces exactly 100 percent", () => {
  const form = read("../components/property-form.tsx")
  assert.match(form, /Add legal owner/)
  assert.match(form, /ownership_relationships/)
  assert.match(form, /Math\.round\(shareTotal \* 100\) !== 10000/)
  assert.match(form, /company_id: formData\.company_id/)
  assert.match(form, /managing_agent_id: formData\.managing_agent_id/)
  assert.match(form, /assigned_member_id: formData\.assigned_member_id/)
})

test("tenant emergency contact email remains wired to the contacts directory", () => {
  const tenantForm = read("../components/tenant-form.tsx")
  const tenantApi = read("../app/api/tenants/route.ts")
  const tenantUpdate = read("../app/api/tenants/[id]/route.ts")
  const contacts = read("../app/dashboard/contacts/page.tsx")
  assert.match(tenantForm, /emergency_contact_email/)
  assert.match(tenantApi, /emergency_contact_email/)
  assert.match(tenantUpdate, /emergency_contact_email/)
  assert.match(contacts, /emergency_contact_email/)
  assert.match(contacts, /tenant\.emergency_contact_email\)/)
})
