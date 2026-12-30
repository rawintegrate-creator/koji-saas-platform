-- Rollback script for Migration 008 (execute manually ONLY during approved rollback)
DROP INDEX IF EXISTS idx_ops_orders_tracking_hash;
ALTER TABLE ops_orders DROP COLUMN IF EXISTS tracking_token_hash;
DROP TABLE IF EXISTS tenant_commerce_entitlements;
DROP TABLE IF EXISTS commerce_voucher_redemptions;
DELETE FROM schema_migrations WHERE filename = '008_commerce_hardening_and_redemptions.sql';
