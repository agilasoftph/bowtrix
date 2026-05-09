/*
  # Fix venue_assignments RLS: allow system admins to read all assignments

  ## Problem
  The SELECT policy on venue_assignments only allowed users to read their own
  assignments (user_id = auth.uid()). System admins assigning venues to other
  users could not read those users' existing assignments, causing the panel to
  always show all venues as unassigned and triggering duplicate-key errors on
  re-save.

  ## Fix
  Add a system admin SELECT policy so admins can read any user's assignments.
*/

CREATE POLICY "System admin can view all venue assignments"
  ON venue_assignments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND user_role = 'system_admin'
    )
  );
