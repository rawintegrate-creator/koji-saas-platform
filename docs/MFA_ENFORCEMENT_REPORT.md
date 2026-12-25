# KOJI SaaS Platform — MFA Enforcement Report (Phase 11)

**Date:** 2026-12-25  
**Branch:** `feat/koji-saas-platform-v2`

## 1. Implemented & Verified Controls

- **PostgreSQL Migration:** `docs/migrations/003_mfa_enrollments.sql` (`mfa_enrollments` table with `last_totp_step`, `ENABLE` + `FORCE ROW LEVEL SECURITY` limiting access to owning `app.current_user_email` or `app.is_platform_operator`). Verified on live `postgres:16` (Bob sees 0 of Alice's rows; Alice sees 1; platform operator sees 1).
- **Replay Protection:** `verifyTotpWithStep()` persists the last accepted 30-second TOTP step in `last_totp_step` and blocks same-window replay with `401 MFA_REPLAY` and audit event `security.mfa_replay_blocked`.
- **Recovery Code Rotation:** `POST /api/saas/mfa/recovery-codes/rotate` requires a valid current TOTP code, regenerates 8 fresh SHA-256-hashed single-use recovery codes, and logs `security.mfa_recovery_rotated`.
- **Login-Step Enforcement:** `createPlatformMfaLoginHook(saasDb)` wired into `server/staffAuth.ts` (`POST /api/staff-auth/login`) via `server.ts`. When MFA is enabled (or `MFA_ENFORCE_PLATFORM_OPERATORS=true` for active `platform_users`), login requires a valid non-replayed TOTP code or single-use recovery code (`req.body.mfaCode` or `x-mfa-code` header).
- **Bug Caught & Fixed:** Updated `platform_users` query in `server/totpMfa.ts` to use the actual `active` column (`INTEGER`) instead of `status`.

## 2. Verification

- `tests/pg-runtime-mfa.test.ts` covers enroll, verify, invalid code rejection, single-use recovery code consumption, recovery code rotation, TOTP replay blocking (`MFA_REPLAY`), unenrolled `platform_operator` blocking (`MFA_REQUIRED`), and disable.
- Live PG16 RLS isolation verified for `mfa_enrollments`.
