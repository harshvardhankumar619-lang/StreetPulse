/*
# Admin Portal — Role-Based Access Control & Status Audit Trail

## Summary
Implements the backend security and data model for the Admin Portal:
- A `profiles` table storing each user's role (`citizen` | `admin`) and display name.
- Automatic profile creation for every new auth user via a trigger.
- Column-level privileges so citizens can never write their own `role`.
- Admin-read-all + citizen-own-only RLS policies on `reports` and `report_status_history`.
- An audit-trail enhancement to `report_status_history` (previous_status, changed_by, note).
- A `SECURITY DEFINER` function `update_report_status` that is the ONLY path to change a
  report status. It verifies the caller is an admin, enforces the valid transition order,
  records the previous status and admin actor in the audit table, and rejects empty
  rejection reasons.

## IMPORTANT — Return type
The production database already has update_report_status returning RETURNS jsonb.
PostgreSQL does not allow CREATE OR REPLACE to change a function's return type
(SQLSTATE 42P13). This migration keeps RETURNS jsonb and uses jsonb_build_object()
instead of RETURN QUERY. The frontend adminApi.ts reads data as a plain object,
which is exactly what jsonb returns — no frontend changes needed.

## Notes
1. Idempotent: uses IF NOT EXISTS and DROP POLICY IF EXISTS before CREATE POLICY.
2. Does not drop or rename existing columns or tables — adds columns only.
3. Existing reports keep working.
4. The trigger auto-creates a citizen profile for every new auth user.
*/

-- ────────────────────────────────────────────────────────────────
-- 1. profiles table
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'citizen',
  full_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_role_check CHECK (role IN ('citizen', 'admin'))
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON profiles TO authenticated;
REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (full_name) ON profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_select_all_authenticated" ON profiles;
CREATE POLICY "profiles_select_all_authenticated" ON profiles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own_full_name" ON profiles;
CREATE POLICY "profiles_update_own_full_name" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Trigger to auto-create a citizen profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name)
  VALUES (
    NEW.id,
    'citizen',
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION handle_new_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION handle_new_user() TO authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ────────────────────────────────────────────────────────────────
-- 2. Backfill profiles for existing auth users
-- ────────────────────────────────────────────────────────────────
INSERT INTO profiles (id, role, full_name)
SELECT
  au.id,
  'citizen',
  COALESCE(au.raw_user_meta_data->>'full_name', split_part(au.email, '@', 1))
FROM auth.users au
WHERE NOT EXISTS (SELECT 1 FROM profiles p WHERE p.id = au.id)
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────
-- 3. Audit-trail columns on report_status_history
-- ────────────────────────────────────────────────────────────────
ALTER TABLE report_status_history
  ADD COLUMN IF NOT EXISTS previous_status text,
  ADD COLUMN IF NOT EXISTS changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_report_status_history_changed_by ON report_status_history(changed_by);

DROP POLICY IF EXISTS "select_own_report_history" ON report_status_history;
DROP POLICY IF EXISTS "select_all_report_history_admin" ON report_status_history;
CREATE POLICY "select_report_history_own_or_admin" ON report_status_history FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM reports r
      WHERE r.id = report_status_history.report_id
        AND (r.user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
    )
  );

DROP POLICY IF EXISTS "insert_own_report_history" ON report_status_history;
CREATE POLICY "insert_own_report_history" ON report_status_history FOR INSERT
  TO authenticated WITH CHECK (
    report_status_history.previous_status IS NULL
    AND report_status_history.changed_by IS NULL
    AND EXISTS (
      SELECT 1 FROM reports r
      WHERE r.id = report_status_history.report_id AND r.user_id = auth.uid()
    )
  );

-- ────────────────────────────────────────────────────────────────
-- 4. reports — admin-read-all + column-level status protection
-- ────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "select_own_reports" ON reports;
DROP POLICY IF EXISTS "select_all_reports_admin" ON reports;
CREATE POLICY "select_reports_own_or_admin" ON reports FOR SELECT
  TO authenticated USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "insert_own_reports" ON reports;
CREATE POLICY "insert_own_reports" ON reports FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_reports" ON reports;
CREATE POLICY "update_own_reports" ON reports FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_reports" ON reports;
CREATE POLICY "delete_own_reports" ON reports FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- Column-level: revoke full UPDATE; grant only non-status citizen-editable columns.
-- status and user_id are NOT client-writable.
REVOKE UPDATE ON reports FROM authenticated;
GRANT UPDATE (photo_url, latitude, longitude, location_description, fault_category, description)
  ON reports TO authenticated;

CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_updated_at ON reports(updated_at DESC);

-- ────────────────────────────────────────────────────────────────
-- 5. update_report_status — the ONLY path to change a report's status
--
-- Returns jsonb to match the existing production function return type.
-- PostgreSQL cannot change a function's return type with CREATE OR REPLACE
-- (SQLSTATE 42P13). Using RETURNS jsonb + jsonb_build_object() preserves
-- backward compatibility with the existing DB and the frontend adminApi.ts,
-- which reads: data.ok, data.previous_status, data.new_status
-- ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_report_status(
  p_report_id uuid,
  p_new_status text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_admin boolean;
  v_current_status text;
  v_previous_status text;
  v_note text := p_note;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role = 'admin' INTO v_is_admin FROM profiles WHERE id = v_caller;
  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Not authorized: administrators only';
  END IF;

  IF p_new_status NOT IN ('under_review', 'in_progress', 'resolved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid target status';
  END IF;

  SELECT status INTO v_current_status FROM reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found';
  END IF;
  v_previous_status := v_current_status;

  -- Enforce the forward workflow.
  IF v_current_status = 'rejected' AND p_new_status <> 'under_review' THEN
    RAISE EXCEPTION 'A rejected report can only be returned to Under Review';
  ELSIF v_current_status = 'resolved' AND p_new_status <> 'rejected' THEN
    RAISE EXCEPTION 'A resolved report cannot be moved except to Rejected';
  ELSIF v_current_status = 'submitted' AND p_new_status NOT IN ('under_review', 'rejected') THEN
    RAISE EXCEPTION 'A submitted report can only move to Under Review or Rejected';
  ELSIF v_current_status = 'under_review' AND p_new_status NOT IN ('in_progress', 'rejected') THEN
    RAISE EXCEPTION 'An under-review report can only move to In Progress or Rejected';
  ELSIF v_current_status = 'in_progress' AND p_new_status NOT IN ('resolved', 'rejected') THEN
    RAISE EXCEPTION 'An in-progress report can only move to Resolved or Rejected';
  END IF;

  -- Rejection requires a reason
  IF p_new_status = 'rejected' THEN
    IF v_note IS NULL OR btrim(v_note) = '' THEN
      RAISE EXCEPTION 'A rejection reason is required';
    END IF;
  END IF;

  UPDATE reports
    SET status = p_new_status, updated_at = now()
    WHERE id = p_report_id;

  -- previous_status and changed_by are added by step 3 (ADD COLUMN IF NOT EXISTS)
  -- earlier in this same migration, so they exist by this point.
  INSERT INTO report_status_history (report_id, previous_status, status, note, changed_by)
  VALUES (p_report_id, v_previous_status, p_new_status, v_note, v_caller);

  -- Return jsonb. Frontend reads: data.ok, data.previous_status, data.new_status
  RETURN jsonb_build_object(
    'ok',              true,
    'previous_status', v_previous_status,
    'new_status',      p_new_status
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION update_report_status(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION update_report_status(uuid, text, text) TO authenticated;

-- ────────────────────────────────────────────────────────────────
-- 6. Admin promotion (operator-only; run in Supabase SQL editor)
-- ────────────────────────────────────────────────────────────────
-- UPDATE profiles SET role = 'admin' WHERE id = '<user-uuid>';
-- or by email:
-- UPDATE profiles p
-- SET role = 'admin'
-- FROM auth.users au
-- WHERE p.id = au.id AND au.email = 'admin@example.com';
