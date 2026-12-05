-- Grants admin to one team member's account, looked up by email.
--
-- The real address was replaced with a placeholder, and the handle removed from this file's
-- name, because the repo is public (DEV-635). Production applied this migration on 2026-03-06,
-- and scripts/apply-migrations.mjs decides what is pending by the version prefix
-- (20260306000001) alone, so editing or renaming the file doesn't re-run it. On a fresh local
-- database the placeholder matches no user, so it does nothing.
--
-- To make someone an admin, set profiles.is_admin directly; don't put an email in a migration.
UPDATE profiles
SET is_admin = true
WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@example.com');
