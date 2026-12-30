-- Rollback script for Migration 010 (execute manually ONLY during approved rollback)
DROP TABLE IF EXISTS rnd_release_snapshots;
DROP TABLE IF EXISTS shift_execution_logs;
DROP TABLE IF EXISTS shift_template_versions;
DROP TABLE IF EXISTS dynamic_form_submissions;
DROP TABLE IF EXISTS dynamic_form_versions;
DROP TABLE IF EXISTS dynamic_form_definitions;
DROP TABLE IF EXISTS navigation_versions;
DELETE FROM schema_migrations WHERE filename = '010_backoffice_v3_builders_and_rnd_hardening.sql';
