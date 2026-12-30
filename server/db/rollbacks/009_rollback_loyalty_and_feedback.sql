-- Rollback script for Migration 009 (execute manually ONLY during approved rollback)
DROP TABLE IF EXISTS commerce_order_feedback;
DROP TABLE IF EXISTS commerce_loyalty_ledger;
DELETE FROM schema_migrations WHERE filename = '009_loyalty_ledger_and_feedback.sql';
