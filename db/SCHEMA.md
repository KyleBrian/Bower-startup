# Live Supabase schema inventory

Verified against Bower's connected Supabase project `kgxyhvzimgybgpuvbcry` on 2026-12-12. This inventory reflects the live `public` schema, not a count of repeated `CREATE TABLE` statements across historical SQL files.

Total public tables: **53**.

| Table | Live columns | Indexes | RLS |
| --- | --- | ---: | :---: |
| `backup_runs` | `id`, `user_id`, `kind`, `format`, `status`, `size_bytes`, `row_count`, `error_message`, `started_at`, `finished_at` | 2 | yes |
| `backups` | `id`, `user_id`, `label`, `kind`, `format`, `size_bytes`, `row_count`, `storage_kind`, `storage_path`, `payload`, `metadata`, `source`, `created_at` | 4 | yes |
| `billing_webhook_events` | `id`, `provider`, `event_id`, `event_type`, `processed_at` | 2 | yes |
| `c2b_transactions` | `id`, `user_id`, `paybill_id`, `transaction_type`, `trans_id`, `trans_time`, `trans_amount`, `business_short_code`, `bill_ref_number`, `invoice_number`, `org_account_balance`, `third_party_trans_id`, `msisdn`, `first_name`, `middle_name`, `last_name`, `matched_tenant_id`, `matched_payment_id`, `match_method`, `match_confidence`, `match_status`, `raw`, `created_at` | 8 | yes |
| `companies` | `id`, `owner_id`, `name`, `slug`, `type`, `address`, `phone`, `website`, `logo_url`, `created_at`, `contact_email`, `emergency_contact_email`, `emergency_contact_phone`, `owner_phone` | 3 | yes |
| `company_channel_reads` | `channel_id`, `member_id`, `last_read_at` | 1 | yes |
| `company_channels` | `id`, `company_id`, `slug`, `name`, `description`, `kind`, `landlord_id`, `created_by`, `created_by_name`, `is_archived`, `created_at`, `updated_at` | 4 | yes |
| `company_events` | `id`, `company_id`, `title`, `description`, `starts_at`, `ends_at`, `type`, `property_id`, `location`, `created_by`, `created_by_name`, `visibility`, `created_at`, `updated_at` | 3 | yes |
| `company_invitations` | `id`, `company_id`, `email`, `name`, `role`, `department`, `job_title`, `token_hash`, `invited_by`, `invited_by_name`, `expires_at`, `accepted_at`, `accepted_by`, `revoked_at`, `status`, `created_at` | 5 | yes |
| `company_messages` | `id`, `company_id`, `channel_id`, `author_member_id`, `author_user_id`, `author_name`, `body`, `mention_member_ids`, `edited_at`, `deleted_at`, `created_at` | 4 | yes |
| `company_presence` | `company_id`, `user_id`, `status`, `last_heartbeat_at` | 1 | yes |
| `company_tasks` | `id`, `company_id`, `title`, `description`, `status`, `priority`, `assignee_member_id`, `landlord_id`, `property_id`, `due_at`, `created_by`, `created_by_name`, `completed_at`, `created_at`, `updated_at` | 3 | yes |
| `contacts` | `id`, `user_id`, `name`, `role`, `email`, `phone`, `company`, `notes`, `properties`, `tags`, `last_contact_at`, `created_at`, `updated_at`, `party_type`, `linked_user_id`, `company_id` | 6 | yes |
| `damages` | `id`, `user_id`, `property_id`, `tenant_id`, `maintenance_id`, `title`, `description`, `location`, `severity`, `status`, `cost`, `estimated_cost`, `photos`, `inspection_id`, `reported_at`, `resolved_at`, `created_at`, `updated_at`, `unit_id`, `management_arrangement_id` | 7 | yes |
| `documents` | `id`, `user_id`, `property_id`, `tenant_id`, `name`, `type`, `file_url`, `file_size`, `mime_type`, `notes`, `created_at`, `title`, `expiry_date`, `reminder_days_before`, `unit_id`, `management_arrangement_id` | 5 | yes |
| `esign_events` | `id`, `request_id`, `event`, `name`, `email`, `ip`, `user_agent`, `created_at` | 2 | yes |
| `esign_requests` | `id`, `user_id`, `tenant_id`, `template_id`, `fields`, `status`, `token_hash`, `expires_at`, `signer_name`, `signer_email`, `signer_ip`, `signer_agent`, `document_hash`, `signed_docx`, `viewed_at`, `signed_at`, `voided_at`, `created_at` | 4 | yes |
| `expenses` | `id`, `user_id`, `property_id`, `category`, `amount`, `description`, `expense_date`, `vendor`, `is_recurring`, `recurring_frequency`, `receipt_url`, `notes`, `created_at`, `next_occurrence`, `parent_recurring_id`, `unit_id`, `management_arrangement_id` | 8 | yes |
| `landlord_assignments` | `id`, `company_id`, `landlord_id`, `member_id`, `role`, `note`, `created_by`, `created_at`, `updated_at` | 5 | yes |
| `late_fee_charges` | `id`, `user_id`, `tenant_id`, `payment_id`, `amount`, `waived`, `applied_at` | 3 | yes |
| `late_fee_policies` | `user_id`, `enabled`, `grace_days`, `fee_type`, `amount`, `percent`, `cap`, `created_at`, `updated_at` | 1 | yes |
| `maintenance_requests` | `id`, `user_id`, `property_id`, `tenant_id`, `title`, `description`, `category`, `priority`, `status`, `contractor_name`, `contractor_phone`, `estimated_cost`, `actual_cost`, `scheduled_date`, `completed_date`, `notes`, `created_at`, `updated_at`, `company_id`, `assigned_member_id`, `responsibility`, `responsibility_note`, `unit_id`, `management_arrangement_id` | 6 | yes |
| `managed_landlord_properties` | `id`, `company_id`, `landlord_id`, `property_id`, `property_party_role_id`, `ownership_percentage`, `created_by`, `created_at` | 5 | yes |
| `managed_landlords` | `id`, `company_id`, `user_id`, `name`, `slug`, `units`, `contact_email`, `contact_phone`, `manager`, `revenue_share`, `notes`, `status`, `onboarded_at`, `emergency_contact_email`, `emergency_contact_phone`, `avatar_path`, `lead_member_id`, `contact_role`, `contact_id` | 8 | yes |
| `mpesa_transactions` | `id`, `user_id`, `tenant_id`, `payment_id`, `phone`, `amount`, `merchant_request_id`, `checkout_request_id`, `status`, `result_code`, `result_desc`, `mpesa_receipt`, `transaction_date`, `raw_response`, `raw_callback`, `created_at`, `completed_at` | 6 | yes |
| `notes` | `id`, `user_id`, `property_id`, `tenant_id`, `title`, `content`, `category`, `priority`, `is_pinned`, `created_at`, `updated_at` | 3 | yes |
| `notifications` | `id`, `user_id`, `type`, `title`, `message`, `severity`, `link`, `is_read`, `metadata`, `created_at`, `company_id`, `actor_user_id`, `actor_name`, `entity_type`, `entity_id`, `audience` | 4 | yes |
| `patches` | `id`, `applied_at`, `description`, `kind`, `sql`, `reversible`, `rollback_sql`, `applied_by`, `metadata` | 2 | yes |
| `paybill_properties` | `paybill_id`, `property_id`, `user_id`, `created_at` | 2 | yes |
| `paybills` | `id`, `user_id`, `company_id`, `label`, `number`, `type`, `c2b_validation_url`, `c2b_confirmation_url`, `active`, `matched_count`, `unmatched_count`, `last_payment_at`, `created_at`, `updated_at`, `is_default`, `verification_status` | 5 | yes |
| `payment_test_attempts` | `id`, `user_id`, `paybill_id`, `amount`, `phone`, `provider_reference`, `status`, `error_code`, `created_at`, `updated_at` | 2 | yes |
| `plans` | `code`, `name`, `description`, `price_kes`, `max_properties`, `max_tenants`, `max_team_members`, `features`, `active`, `sort_order`, `created_at` | 1 | yes |
| `properties` | `id`, `user_id`, `name`, `address`, `city`, `county`, `type`, `bedrooms`, `bathrooms`, `rent_amount`, `monthly_rent`, `deposit_amount`, `size_sqft`, `status`, `description`, `amenities`, `created_at`, `updated_at`, `latitude`, `longitude`, `geocoded_at`, `landlord_id`, `managing_agent_id`, `company_id`, `assigned_member_id`, `country` | 7 | yes |
| `property_management_arrangements` | `id`, `property_id`, `unit_id`, `company_id`, `agreement_reference`, `service_scope`, `fee_model`, `fee_percentage`, `fixed_fee_amount`, `per_unit_fee_amount`, `currency`, `billing_frequency`, `effective_from`, `effective_to`, `status`, `lead_member_id`, `assigned_member_id`, `agreement_document_id`, `notes`, `created_by`, `created_at`, `updated_at` | 5 | yes |
- `properties.ownership_status` is `unverified` for legacy records until legal owner relationships are recorded. A verified property must retain at least one owner and owner shares totalling exactly 100%; the database enforces this at transaction commit.
| `property_party_roles` | `id`, `user_id`, `property_id`, `contact_id`, `role`, `ownership_percentage`, `management_scope`, `is_primary`, `created_at` | 5 | yes |
| `property_photos` | `id`, `user_id`, `property_id`, `file_url`, `caption`, `display_order`, `is_cover`, `uploaded_at`, `storage_path` | 4 | yes |
| `property_units` | `id`, `property_id`, `unit_code`, `name`, `unit_type`, `floor_label`, `bedrooms`, `bathrooms`, `area_sqft`, `rent_amount`, `deposit_amount`, `status`, `amenities`, `notes`, `created_by`, `created_at`, `updated_at` | 4 | yes |
| `quotations` | `id`, `user_id`, `property_id`, `maintenance_id`, `contact_id`, `title`, `description`, `status`, `amount`, `notes`, `requested_at`, `responded_at`, `approved_at`, `expires_at`, `created_at`, `updated_at` | 4 | yes |
| `reconciliation_audit` | `id`, `user_id`, `c2b_transaction_id`, `rule_id`, `decision`, `matched_tenant_id`, `matched_payment_id`, `confidence`, `notes`, `decided_at` | 3 | yes |
| `reconciliation_rules` | `id`, `user_id`, `paybill_id`, `name`, `match_by`, `priority`, `active`, `config`, `created_at`, `updated_at` | 3 | yes |
| `rent_payments` | `id`, `user_id`, `tenant_id`, `property_id`, `amount`, `due_date`, `paid_date`, `payment_date`, `payment_method`, `status`, `late_fee`, `reference_number`, `notes`, `created_at`, `unit_id`, `management_arrangement_id` | 6 | yes |
| `restore_runs` | `id`, `user_id`, `backup_id`, `status`, `before_counts`, `after_counts`, `tables_restored`, `error_message`, `started_at`, `finished_at` | 2 | yes |
| `sms_messages` | `id`, `user_id`, `tenant_id`, `phone`, `body`, `status`, `provider`, `provider_ref`, `error`, `created_at`, `sent_at` | 3 | yes |
| `sms_settings` | `user_id`, `enabled`, `days_before`, `sender_id`, `updated_at` | 1 | yes |
| `subscription_events` | `id`, `user_id`, `event`, `from_plan`, `to_plan`, `from_status`, `to_status`, `days_granted`, `reason`, `actor`, `metadata`, `created_at` | 3 | yes |
| `subscription_payments` | `id`, `user_id`, `plan_code`, `amount`, `phone`, `checkout_request_id`, `merchant_request_id`, `stripe_session_id`, `stripe_payment_intent_id`, `status`, `result_code`, `result_desc`, `mpesa_receipt`, `created_at`, `completed_at`, `transaction_date`, `raw_callback`, `kind`, `provider`, `attempt`, `invoice_no`, `period_start`, `period_end` | 6 | yes |
| `subscriptions` | `id`, `user_id`, `plan_code`, `status`, `trial_ends_at`, `current_period_start`, `current_period_end`, `cancel_at`, `canceled_at`, `last_payment_id`, `last_payment_method`, `notes`, `properties_count`, `tenants_count`, `created_at`, `updated_at`, `auto_renew`, `payment_phone`, `grace_ends_at`, `renewal_attempts`, `last_renewal_attempt_at`, `last_renewal_notice_at`, `billing_interval`, `stripe_customer_id`, `stripe_subscription_id`, `provider` | 6 | yes |
| `system_version` | `id`, `schema_version`, `last_patch_id`, `installed_at` | 1 | yes |
| `team_members` | `id`, `company_id`, `user_id`, `name`, `email`, `role`, `invited_at`, `accepted_at`, `emergency_contact_email`, `emergency_contact_phone`, `status`, `invited_by`, `avatar_url`, `department`, `job_title`, `phone`, `last_seen_at`, `capacity_units`, `manager_member_id`, `employment_type`, `started_at` | 6 | yes |
| `tenant_portal_tokens` | `id`, `user_id`, `tenant_id`, `token_hash`, `expires_at`, `revoked_at`, `last_used_at`, `created_at` | 4 | yes |
| `tenant_users` | `id`, `user_id`, `tenant_id`, `invited_by`, `invited_at`, `accepted_at` | 5 | yes |
| `tenants` | `id`, `user_id`, `property_id`, `full_name`, `first_name`, `last_name`, `email`, `phone`, `national_id`, `emergency_contact_name`, `emergency_contact_phone`, `lease_start_date`, `lease_end_date`, `monthly_rent`, `deposit_amount`, `status`, `notes`, `created_at`, `updated_at`, `company_id`, `assigned_member_id`, `emergency_contact_email`, `unit_id`, `management_arrangement_id` | 7 | yes |
| `user_profiles` | `id`, `user_id`, `full_name`, `first_name`, `last_name`, `company_name`, `phone`, `address`, `city`, `county`, `timezone`, `currency`, `date_format`, `notification_preferences`, `created_at`, `updated_at`, `auto_backup`, `auto_backup_frequency`, `date_of_birth`, `emergency_contact_name`, `emergency_contact_email`, `emergency_contact_phone`, `avatar_path`, `avatar_url` | 3 | yes |

## Property, ownership and management model

- `contacts` remains the shared personal/company contact directory. `property_party_roles` links contacts to properties as legal owners, managers, agents or agencies.
- `managed_landlords` and `managed_landlord_properties` remain the company landlord CRM and portfolio links. Company landlord conversations continue to use `company_channels`.
- `property_units` stores individual lettable/occupiable units. Unit codes are unique within a property. Operational records retain unit links; a referenced unit cannot be hard-deleted.
- `property_management_arrangements` stores company-specific management agreements with property/unit scope, service scope, effective dates, lead/assigned staff, currency, billing frequency and fee model (`percentage`, `fixed`, `hybrid`, `per_unit`, `none`).
- Active/pending agreements cannot overlap the same unit/service/date scope. Empty unit scope means the whole property; an empty service scope means all services.
- `tenants`, `rent_payments`, `maintenance_requests`, `damages`, `documents` and `expenses` carry `unit_id` and `management_arrangement_id` where applicable. Tenant unit context is propagated to rent, maintenance, damage and document records by database triggers.
- Operational RLS is service-scoped for leasing/tenant relations, rent collection/accounting, maintenance/inspections and expenses. Company role permissions distinguish administrators/managers, agents and accountants.
- Existing `properties.company_id` remains the legacy primary workspace relationship. Once active management agreements exist, operational access for company workspaces is determined by those explicit scopes rather than assuming the primary company controls every service.

## Migration notes

- Migration 33 and follow-up migrations extended the existing Contacts/landlord model and added emergency-contact email.
- Migrations 34–49 added transactional ownership, company landlord portfolio links, relationship RLS hardening and generated-rent update handling.
- Migration 50 added units, management agreements, unit/arrangement foreign keys and service-scoped operational access.
- Migration 51 corrected the cross-table arrangement assignment trigger so it handles table-specific fields safely.
- Migration 52 keeps the property/company assignment in sync when tenant and maintenance records are linked to an active agreement.
- Migration 53 derives unit occupancy from active tenants, prevents retiring occupied units and rejects new assignments to retired units.

## Important limitation

Management fee terms are stored and validated as agreement data. This schema does **not** yet automatically accrue management fees, split rent receipts, create agency invoices or post fees to the accounting ledger. Those financial workflows require a separately tested billing and reconciliation implementation.

Do not treat an existing `properties.company_id` as proof that a signed management agreement exists. Existing properties were not backfilled with invented agreements.
