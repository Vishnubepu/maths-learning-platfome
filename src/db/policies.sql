-- Vees Square PostgreSQL Row-Level Security (RLS) Policy Reference
-- Applied alongside strict Express server-side authorization & ownership checks.
-- Session claims (`app.current_user_id` and `app.current_user_role`) are bound per request transaction when enforced at the DB connection layer.

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_events ENABLE ROW LEVEL SECURITY;

-- Profiles: students only view/edit their own row; super_admin accesses all
DROP POLICY IF EXISTS profiles_self_or_admin ON profiles;
CREATE POLICY profiles_self_or_admin ON profiles
  USING (
    current_setting('app.current_user_role', true) = 'super_admin'
    OR id::text = current_setting('app.current_user_id', true)
  );

-- Subscriptions: students view only their own rows; super_admin manages all
DROP POLICY IF EXISTS subscriptions_owner_select ON subscriptions;
CREATE POLICY subscriptions_owner_select ON subscriptions
  FOR SELECT
  USING (
    current_setting('app.current_user_role', true) = 'super_admin'
    OR student_id::text = current_setting('app.current_user_id', true)
  );

DROP POLICY IF EXISTS subscriptions_admin_write ON subscriptions;
CREATE POLICY subscriptions_admin_write ON subscriptions
  FOR ALL
  USING (current_setting('app.current_user_role', true) = 'super_admin')
  WITH CHECK (current_setting('app.current_user_role', true) = 'super_admin');

-- Payments: students view only their own payments; writes restricted to server/admin
DROP POLICY IF EXISTS payments_owner_select ON payments;
CREATE POLICY payments_owner_select ON payments
  FOR SELECT
  USING (
    current_setting('app.current_user_role', true) = 'super_admin'
    OR student_id::text = current_setting('app.current_user_id', true)
  );

-- Progress & Answers: strictly student-owned or super_admin/teacher read
DROP POLICY IF EXISTS lesson_progress_owner ON lesson_progress;
CREATE POLICY lesson_progress_owner ON lesson_progress
  USING (
    current_setting('app.current_user_role', true) IN ('super_admin', 'teacher')
    OR student_id::text = current_setting('app.current_user_id', true)
  );

DROP POLICY IF EXISTS student_answers_owner ON student_answers;
CREATE POLICY student_answers_owner ON student_answers
  USING (
    current_setting('app.current_user_role', true) IN ('super_admin', 'teacher')
    OR student_id::text = current_setting('app.current_user_id', true)
  );

-- Subscription events: viewable by super_admin or owning student
DROP POLICY IF EXISTS subscription_events_owner_select ON subscription_events;
CREATE POLICY subscription_events_owner_select ON subscription_events
  FOR SELECT
  USING (
    current_setting('app.current_user_role', true) = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM subscriptions s
      WHERE s.id = subscription_events.subscription_id
      AND s.student_id::text = current_setting('app.current_user_id', true)
    )
  );
