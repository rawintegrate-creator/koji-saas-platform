-- Rollback script for Migration 007 (execute manually ONLY during approved rollback)
DROP TABLE IF EXISTS customer_favorites;
DROP TABLE IF EXISTS customer_addresses;
DROP TABLE IF EXISTS commerce_payment_events;
DROP TABLE IF EXISTS commerce_payments;
DROP TABLE IF EXISTS commerce_cart_items;
DROP TABLE IF EXISTS commerce_carts;
DROP TABLE IF EXISTS commerce_vouchers;
DROP TABLE IF EXISTS commerce_delivery_zones;
DROP TABLE IF EXISTS storefront_versions;
DROP TABLE IF EXISTS storefront_discovery_profiles;
DELETE FROM schema_migrations WHERE filename = '007_public_commerce_and_storefront.sql';
