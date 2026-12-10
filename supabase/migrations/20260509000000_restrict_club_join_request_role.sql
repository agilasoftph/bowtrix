/*
  # Restrict the role on club join requests

  ## Security
  - A join request may only be inserted as role 'member' with status 'pending'.
  - Approving a request (status changing to 'approved') always stores role
    'member'. Promoting a member is a separate update by a club admin.
  - Pending requests that already carry another role are reset to 'member'.
*/

DROP POLICY IF EXISTS "Users can request club membership" ON club_members;

CREATE POLICY "Users can request club membership"
  ON club_members FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND role = 'member'
  );

CREATE OR REPLACE FUNCTION reset_club_member_role_on_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    NEW.role := 'member';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reset_club_member_role_on_approval ON club_members;
CREATE TRIGGER trg_reset_club_member_role_on_approval
  BEFORE UPDATE ON club_members
  FOR EACH ROW EXECUTE FUNCTION reset_club_member_role_on_approval();

UPDATE club_members
SET role = 'member'
WHERE status <> 'approved'
  AND role IS DISTINCT FROM 'member';
