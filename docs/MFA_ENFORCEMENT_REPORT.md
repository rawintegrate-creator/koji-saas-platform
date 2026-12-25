# KOJI SaaS Platform — MFA Enforcement Report (Phase 12)

**Date:** 2026-12-25  
**Branch:** `feat/koji-saas-platform-v2`

## 1. Controls Implemented & Verified

- **Migration `003_mfa_enrollments.sql`**: `mfa_enrollments` table with `last_totp_step` and `ENABLE` + `FORCE ROW LEVEL SECURITY` scoped by `app.current_user_email` or `app.is_platform_operator`.
- **Async PG16 Service (`createAsyncMfaService` in `server/totpMfa.ts`)**: Zero `node:sqlite` calls. Verified live against `postgres:16`:
  - `enroll` → `verify` valid TOTP (`method: 'totp'`)
  - Same-window replay blocked (`code: 'MFA_REPLAY'`)
  - Cross-user `bob@koji.local` blocked from verifying/accessing `alice@koji.local` (`FORCE RLS`)
  - Recovery code rotation (8 fresh codes)
  - Single-use recovery code consumed once and rejected on reuse
  - Disable rejected with invalid code, succeeded with valid TOTP
- **Login Enforcement (`createPlatformMfaLoginHook` + `server/staffAuth.ts`)**: Blocks unenrolled operators when `MFA_ENFORCE_PLATFORM_OPERATORS=true` (`401 MFA_REQUIRED`), blocks replay (`401 MFA_REPLAY`), and logs audit events.
