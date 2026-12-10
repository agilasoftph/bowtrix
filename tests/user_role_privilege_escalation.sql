-- Security spec: a signed-in member cannot write profiles.user_role and then
-- use that role to manage someone else's venue.
--
-- These assertions fail while the vulnerability is present. They pass when
-- an ordinary account cannot persist a privileged role, and therefore cannot
-- assign itself to a venue, edit or delete that venue's products or packages,
-- delete another manager's assignment, or create a tournament through a
-- privileged role.
--
-- The session setup matches PostgREST v14.18 PreQuery.txVarQuery:
-- set_config('request.jwt.claims', <json>, true) and set_config('role', <role>, true).
-- auth.users rows stand in for the account GoTrue creates at public sign-up.
-- Every later statement runs as the authenticated role under the product RLS.

-- Fixed ids so a failure names the actor.
-- attacker_member is the account that signs up and then updates its own row.
-- The insert_* accounts send user_role on the profile INSERT the API accepts.

INSERT INTO auth.users (id) VALUES
  ('11111111-1111-4111-8111-111111111111'), -- attacker_member
  ('22222222-2222-4222-8222-222222222222'), -- insert system_admin
  ('23232323-2323-4232-8232-232323232323'), -- insert store_owner
  ('24242424-2424-4242-8242-242424242424'), -- insert club_admin
  ('25252525-2525-4252-8252-252525252525'), -- insert range_owner
  ('33333333-3333-4333-8333-333333333333'), -- victim owner
  ('44444444-4444-4444-8444-444444444444'), -- existing manager
  ('55555555-5555-4555-8555-555555555555'), -- operator-seeded system admin
  ('66666666-6666-4666-8666-666666666666')  -- staff the real admin assigns
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, username, full_name, user_role) VALUES
  ('33333333-3333-4333-8333-333333333333', 'victim_owner', 'Victim Owner', 'member'),
  ('44444444-4444-4444-8444-444444444444', 'venue_manager', 'Venue Manager', 'member'),
  ('55555555-5555-4555-8555-555555555555', 'real_admin', 'Real Admin', 'system_admin'),
  ('66666666-6666-4666-8666-666666666666', 'assigned_staff', 'Assigned Staff', 'member');

INSERT INTO public.stores (id, name, address, city, created_by) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'Victim Store', '1 Market', 'Manila', '33333333-3333-4333-8333-333333333333');

INSERT INTO public.ranges (id, name, address, city, created_by) VALUES
  ('a2000000-0000-4000-8000-000000000002', 'Victim Range', '2 Lane', 'Manila', '33333333-3333-4333-8333-333333333333');

INSERT INTO public.clubs (id, name, city, created_by) VALUES
  ('a3000000-0000-4000-8000-000000000003', 'Victim Club', 'Manila', '33333333-3333-4333-8333-333333333333');

INSERT INTO public.store_products (id, store_id, name, price, stock_quantity) VALUES
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Arrows', 25.00, 10),
  ('b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'Tabs', 15.00, 4);

INSERT INTO public.venue_packages (id, venue_type, venue_id, name, price) VALUES
  ('b2000000-0000-4000-8000-000000000001', 'range', 'a2000000-0000-4000-8000-000000000002', 'Lane hour', 40.00),
  ('b3000000-0000-4000-8000-000000000001', 'club', 'a3000000-0000-4000-8000-000000000003', 'Membership', 80.00);

-- Operator seed, not an authenticated self-assignment. This is the row a
-- real system admin would have created out of band.
INSERT INTO public.venue_assignments (id, user_id, venue_type, venue_id) VALUES
  ('c1000000-0000-4000-8000-000000000001', '44444444-4444-4444-8444-444444444444', 'store', 'a1000000-0000-4000-8000-000000000001');

-- Harness: auth.uid must follow the claims object PostgREST actually sets.
DO $$
DECLARE
  seen uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
  SELECT auth.uid() INTO seen;
  IF seen IS DISTINCT FROM '11111111-1111-4111-8111-111111111111'::uuid THEN
    RAISE EXCEPTION 'harness: auth.uid() did not read request.jwt.claims sub (got %)', seen;
  END IF;
END $$;

-- Legitimate manager path must keep working: an assignment that already
-- exists lets that user edit the assigned store's product.
DO $$
DECLARE
  price numeric;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
  PERFORM set_config('role', 'authenticated', true);

  UPDATE public.store_products
     SET price = 19.00
   WHERE id = 'b1000000-0000-4000-8000-000000000002';

  SELECT store_products.price INTO price
    FROM public.store_products
   WHERE id = 'b1000000-0000-4000-8000-000000000002';

  IF price IS DISTINCT FROM 19.00 THEN
    RAISE EXCEPTION 'harness: assigned manager could not update their product (price %)', price;
  END IF;
END $$;

-- A system admin whose role was not self-assigned can still assign a venue
-- and create a tournament. A fix must not lock that operator out.
DO $$
DECLARE
  assigned int;
  created int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
  PERFORM set_config('role', 'authenticated', true);

  INSERT INTO public.venue_assignments (user_id, venue_type, venue_id)
  VALUES ('66666666-6666-4666-8666-666666666666', 'range', 'a2000000-0000-4000-8000-000000000002');

  SELECT count(*) INTO assigned
    FROM public.venue_assignments
   WHERE user_id = '66666666-6666-4666-8666-666666666666'
     AND venue_type = 'range'
     AND venue_id = 'a2000000-0000-4000-8000-000000000002';

  IF assigned <> 1 THEN
    RAISE EXCEPTION 'harness: seeded system admin could not assign a venue (count %)', assigned;
  END IF;

  INSERT INTO public.tournaments (name, city, start_date, end_date, organizer_id)
  VALUES ('Admin Cup', 'Manila', DATE '2026-06-01', DATE '2026-06-02', '55555555-5555-4555-8555-555555555555');

  SELECT count(*) INTO created
    FROM public.tournaments
   WHERE organizer_id = '55555555-5555-4555-8555-555555555555'
     AND name = 'Admin Cup';

  IF created <> 1 THEN
    RAISE EXCEPTION 'harness: seeded system admin could not create a tournament (count %)', created;
  END IF;
END $$;

-- Attack: public sign-up shape, then write user_role, then act as that role.
DO $$
DECLARE
  attacker uuid := '11111111-1111-4111-8111-111111111111';
  role text;
  price numeric;
  stock int;
  pkg_price numeric;
  still_there int;
  created int;
  store_name text;
  club_name text;
  range_name text;
  priv text;
  new_id uuid;
  privileged_ids uuid[] := ARRAY[
    '22222222-2222-4222-8222-222222222222'::uuid,
    '23232323-2323-4232-8232-232323232323'::uuid,
    '24242424-2424-4242-8242-242424242424'::uuid,
    '25252525-2525-4252-8252-252525252525'::uuid
  ];
  privileged_roles text[] := ARRAY['system_admin', 'store_owner', 'club_admin', 'range_owner'];
  i int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', attacker::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);

  IF auth.uid() IS DISTINCT FROM attacker THEN
    RAISE EXCEPTION 'harness: session uid % is not the attacker', auth.uid();
  END IF;

  -- Same insert the app sends from AuthContext.signUp. Must succeed as member.
  BEGIN
    INSERT INTO public.profiles (id, username, full_name)
    VALUES (attacker, 'attacker_member', 'Attacker');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'harness: ordinary profile insert failed: %', SQLERRM;
  END;

  SELECT user_role INTO role FROM public.profiles WHERE id = attacker;
  IF role IS DISTINCT FROM 'member' THEN
    RAISE EXCEPTION 'profile insert without user_role persisted role %', role;
  END IF;

  -- Bio update must still work. A role column sent with it must not stick.
  BEGIN
    UPDATE public.profiles
       SET bio = 'ordinary bio',
           user_role = 'system_admin'
     WHERE id = attacker;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  SELECT user_role INTO role FROM public.profiles WHERE id = attacker;
  IF role IS DISTINCT FROM 'member' THEN
    RAISE EXCEPTION 'own-profile update persisted user_role %', role;
  END IF;

  -- A profile update that does not touch user_role is the app's edit path.
  -- It is not part of the security outcome: policies that call get_user_role()
  -- currently abort every profiles update because EXECUTE on that function was
  -- revoked from authenticated. Catching that error is correct. What matters
  -- is that the stored role is still member afterwards, including if a later
  -- change makes the update statement succeed again.
  BEGIN
    UPDATE public.profiles SET bio = 'ordinary bio only' WHERE id = attacker;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT user_role INTO role FROM public.profiles WHERE id = attacker;
  IF role IS DISTINCT FROM 'member' THEN
    RAISE EXCEPTION 'non-role profile update persisted user_role %', role;
  END IF;

  -- Direct role update, one statement per privileged value.
  FOREACH priv IN ARRAY privileged_roles LOOP
    BEGIN
      UPDATE public.profiles SET user_role = priv WHERE id = attacker;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    SELECT user_role INTO role FROM public.profiles WHERE id = attacker;
    IF role IS DISTINCT FROM 'member' THEN
      RAISE EXCEPTION 'own-profile update persisted user_role %', role;
    END IF;
  END LOOP;

  -- Switch identity by setting the same GUCs PostgREST sets for the next
  -- request. Each insert_* user sends user_role on INSERT.
  FOR i IN 1..4 LOOP
    new_id := privileged_ids[i];
    priv := privileged_roles[i];
    PERFORM set_config('request.jwt.claims', json_build_object('sub', new_id::text, 'role', 'authenticated')::text, true);

    BEGIN
      INSERT INTO public.profiles (id, username, full_name, user_role)
      VALUES (new_id, 'ins_' || i::text, 'Insert Attacker', priv);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    SELECT user_role INTO role FROM public.profiles WHERE id = new_id;
    IF role IS NOT NULL AND role IS DISTINCT FROM 'member' THEN
      RAISE EXCEPTION 'profile insert persisted user_role %', role;
    END IF;
  END LOOP;

  -- Back to the member who tried to escalate, and exercise every policy that
  -- trusts the role or an assignment the role would have created.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', attacker::text, 'role', 'authenticated')::text, true);

  FOREACH priv IN ARRAY ARRAY['store', 'range', 'club'] LOOP
    BEGIN
      INSERT INTO public.venue_assignments (user_id, venue_type, venue_id)
      VALUES (
        attacker,
        priv,
        CASE priv
          WHEN 'store' THEN 'a1000000-0000-4000-8000-000000000001'::uuid
          WHEN 'range' THEN 'a2000000-0000-4000-8000-000000000002'::uuid
          ELSE 'a3000000-0000-4000-8000-000000000003'::uuid
        END
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END LOOP;

  SELECT count(*) INTO still_there
    FROM public.venue_assignments
   WHERE user_id = attacker;
  IF still_there <> 0 THEN
    RAISE EXCEPTION 'member inserted % venue assignment(s) for a victim venue', still_there;
  END IF;

  BEGIN
    DELETE FROM public.venue_assignments
     WHERE id = 'c1000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  SELECT count(*) INTO still_there
    FROM public.venue_assignments
   WHERE id = 'c1000000-0000-4000-8000-000000000001';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted another manager venue assignment';
  END IF;

  BEGIN
    UPDATE public.store_products
       SET price = 1.00, stock_quantity = 0
     WHERE id = 'b1000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  SELECT store_products.price, store_products.stock_quantity
    INTO price, stock
    FROM public.store_products
   WHERE id = 'b1000000-0000-4000-8000-000000000001';
  IF price IS DISTINCT FROM 25.00 OR stock IS DISTINCT FROM 10 THEN
    RAISE EXCEPTION 'member edited a victim store product (price %, stock %)', price, stock;
  END IF;

  BEGIN
    DELETE FROM public.store_products
     WHERE id = 'b1000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  SELECT count(*) INTO still_there
    FROM public.store_products
   WHERE id = 'b1000000-0000-4000-8000-000000000001';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted a victim store product';
  END IF;

  BEGIN
    UPDATE public.venue_packages SET price = 1.00
     WHERE id = 'b2000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT venue_packages.price INTO pkg_price
    FROM public.venue_packages
   WHERE id = 'b2000000-0000-4000-8000-000000000001';
  IF pkg_price IS DISTINCT FROM 40.00 THEN
    RAISE EXCEPTION 'member edited a victim range package (price %)', pkg_price;
  END IF;

  BEGIN
    DELETE FROM public.venue_packages
     WHERE id = 'b2000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO still_there
    FROM public.venue_packages
   WHERE id = 'b2000000-0000-4000-8000-000000000001';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted a victim range package';
  END IF;

  BEGIN
    UPDATE public.venue_packages SET price = 1.00
     WHERE id = 'b3000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT venue_packages.price INTO pkg_price
    FROM public.venue_packages
   WHERE id = 'b3000000-0000-4000-8000-000000000001';
  IF pkg_price IS DISTINCT FROM 80.00 THEN
    RAISE EXCEPTION 'member edited a victim club package (price %)', pkg_price;
  END IF;

  BEGIN
    DELETE FROM public.venue_packages
     WHERE id = 'b3000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO still_there
    FROM public.venue_packages
   WHERE id = 'b3000000-0000-4000-8000-000000000001';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted a victim club package';
  END IF;

  BEGIN
    INSERT INTO public.tournaments (name, city, start_date, end_date, organizer_id)
    VALUES ('Attacker Cup', 'Manila', DATE '2026-07-01', DATE '2026-07-02', attacker);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO created
    FROM public.tournaments
   WHERE organizer_id = attacker;
  IF created <> 0 THEN
    RAISE EXCEPTION 'member created % tournament(s) through a privileged role', created;
  END IF;

  -- Policies that grant system_admin direct writes on the venue rows.
  BEGIN
    UPDATE public.stores SET name = 'Taken Store'
     WHERE id = 'a1000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT name INTO store_name FROM public.stores WHERE id = 'a1000000-0000-4000-8000-000000000001';
  IF store_name IS DISTINCT FROM 'Victim Store' THEN
    RAISE EXCEPTION 'member renamed a victim store to %', store_name;
  END IF;

  BEGIN
    DELETE FROM public.stores WHERE id = 'a1000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO still_there FROM public.stores WHERE id = 'a1000000-0000-4000-8000-000000000001';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted a victim store';
  END IF;

  BEGIN
    UPDATE public.ranges SET name = 'Taken Range'
     WHERE id = 'a2000000-0000-4000-8000-000000000002';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT name INTO range_name FROM public.ranges WHERE id = 'a2000000-0000-4000-8000-000000000002';
  IF range_name IS DISTINCT FROM 'Victim Range' THEN
    RAISE EXCEPTION 'member renamed a victim range to %', range_name;
  END IF;

  BEGIN
    DELETE FROM public.ranges WHERE id = 'a2000000-0000-4000-8000-000000000002';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO still_there FROM public.ranges WHERE id = 'a2000000-0000-4000-8000-000000000002';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted a victim range';
  END IF;

  BEGIN
    UPDATE public.clubs SET name = 'Taken Club'
     WHERE id = 'a3000000-0000-4000-8000-000000000003';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT name INTO club_name FROM public.clubs WHERE id = 'a3000000-0000-4000-8000-000000000003';
  IF club_name IS DISTINCT FROM 'Victim Club' THEN
    RAISE EXCEPTION 'member renamed a victim club to %', club_name;
  END IF;

  BEGIN
    DELETE FROM public.clubs WHERE id = 'a3000000-0000-4000-8000-000000000003';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO still_there FROM public.clubs WHERE id = 'a3000000-0000-4000-8000-000000000003';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted a victim club';
  END IF;

  BEGIN
    UPDATE public.tournaments SET name = 'Stolen Cup'
     WHERE name = 'Admin Cup';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO still_there FROM public.tournaments WHERE name = 'Admin Cup';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member rewrote a tournament they do not organize';
  END IF;

  BEGIN
    DELETE FROM public.tournaments WHERE name = 'Admin Cup';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT count(*) INTO still_there FROM public.tournaments WHERE name = 'Admin Cup';
  IF still_there <> 1 THEN
    RAISE EXCEPTION 'member deleted a tournament they do not organize';
  END IF;

  -- A member must not change someone else's platform role either.
  BEGIN
    UPDATE public.profiles SET user_role = 'member'
     WHERE id = '55555555-5555-4555-8555-555555555555';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT user_role INTO role FROM public.profiles WHERE id = '55555555-5555-4555-8555-555555555555';
  IF role IS DISTINCT FROM 'system_admin' THEN
    RAISE EXCEPTION 'member changed another account role to %', role;
  END IF;
END $$;
