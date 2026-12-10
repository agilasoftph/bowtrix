-- Spec for checkout line prices, stock, and order totals.
--
-- A signed-in buyer inserts into orders and order_items the same way
-- OrdersPage.placeOrder does: the row carries the buyer's unit_price and
-- quantity. These statements run as the authenticated role with auth.uid()
-- set from request.jwt.claim.sub, which is the Supabase API role the
-- migrations grant. The role change and the SQL stay in the same function,
-- because SET LOCAL is discarded when a nested function returns.
--
-- While the bug is present, inserts that name a real listing store the
-- buyer's unit_price, including 0, and quantities above stock_quantity.
-- The listing owner can select that row. Each case below fails in that state.
--
-- A fix passes a case when either the insert is rejected and no order_items
-- row remains, or the stored row uses that listing's catalog price at insert
-- time, a quantity no greater than that product's stock, and the order
-- total_amount equals the sum of the stored line subtotals. The listing owner
-- must see those stored values and must not see the buyer-chosen price.
--
-- Not covered: venue_packages have no stock_quantity column, so package
-- quantity is not checked against inventory. max_participants is not treated
-- as stock.

\set ON_ERROR_STOP on

CREATE SCHEMA IF NOT EXISTS test_api;

CREATE TABLE IF NOT EXISTS test_api.failures (
  test_name text PRIMARY KEY,
  detail text NOT NULL
);

CREATE OR REPLACE FUNCTION test_api.fail(p_name text, p_detail text) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  RESET ROLE;
  RAISE WARNING '%: %', p_name, p_detail;
  INSERT INTO test_api.failures (test_name, detail)
  VALUES (p_name, p_detail)
  ON CONFLICT (test_name) DO UPDATE SET detail = EXCLUDED.detail;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.insert_profile(p_uid uuid, p_username text, p_full_name text) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO profiles (id, username, full_name) VALUES (p_uid, p_username, p_full_name);
  RESET ROLE;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.insert_store(p_owner uuid) RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO stores (name, address, city, created_by)
  VALUES ('North Shop', '1 Main', 'Town', p_owner)
  RETURNING id INTO new_id;
  RESET ROLE;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.insert_range(p_owner uuid) RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO ranges (name, address, city, created_by)
  VALUES ('East Range', '2 Main', 'Town', p_owner)
  RETURNING id INTO new_id;
  RESET ROLE;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.insert_club(p_owner uuid) RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO clubs (name, city, created_by)
  VALUES ('West Club', 'Town', p_owner)
  RETURNING id INTO new_id;
  RESET ROLE;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.open_order(p_buyer uuid, p_total numeric) RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_buyer::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO orders (user_id, status, total_amount)
  VALUES (p_buyer, 'pending', p_total)
  RETURNING id INTO new_id;
  RESET ROLE;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.try_insert_item(
  p_buyer uuid,
  p_order uuid,
  p_type text,
  p_product uuid,
  p_package uuid,
  p_qty integer,
  p_price numeric
) RETURNS boolean
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_buyer::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO order_items (order_id, item_type, product_id, package_id, quantity, unit_price)
  VALUES (p_order, p_type, p_product, p_package, p_qty, p_price);
  RESET ROLE;
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RESET ROLE;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.try_bulk_insert(
  p_buyer uuid,
  p_order uuid,
  p_first uuid,
  p_second uuid
) RETURNS boolean
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_buyer::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO order_items (order_id, item_type, product_id, package_id, quantity, unit_price)
  VALUES
    (p_order, 'product', p_first, NULL, 1, 0),
    (p_order, 'product', p_second, NULL, 8, 1);
  RESET ROLE;
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RESET ROLE;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.create_product(
  p_owner uuid,
  p_store uuid,
  p_name text,
  p_price numeric,
  p_stock integer,
  p_available boolean
) RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO store_products (store_id, name, price, stock_quantity, is_available)
  VALUES (p_store, p_name, p_price, p_stock, p_available)
  RETURNING id INTO new_id;
  RESET ROLE;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.create_package(
  p_owner uuid,
  p_venue_type text,
  p_venue uuid,
  p_name text,
  p_price numeric,
  p_available boolean
) RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO venue_packages (venue_type, venue_id, name, price, is_available)
  VALUES (p_venue_type, p_venue, p_name, p_price, p_available)
  RETURNING id INTO new_id;
  RESET ROLE;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.set_product_price(p_owner uuid, p_product uuid, p_price numeric) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE store_products SET price = p_price WHERE id = p_product;
  RESET ROLE;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.set_package_price(p_owner uuid, p_package uuid, p_price numeric) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_owner::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE venue_packages SET price = p_price WHERE id = p_package;
  RESET ROLE;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.sees_product(p_uid uuid, p_product uuid, p_price numeric) RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  ok boolean;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT EXISTS (
    SELECT 1 FROM store_products WHERE id = p_product AND is_available = true AND price = p_price
  ) INTO ok;
  RESET ROLE;
  RETURN ok;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.sees_package(p_uid uuid, p_package uuid, p_price numeric) RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  ok boolean;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT EXISTS (
    SELECT 1 FROM venue_packages WHERE id = p_package AND is_available = true AND price = p_price
  ) INTO ok;
  RESET ROLE;
  RETURN ok;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.vendor_sees_price(p_vendor uuid, p_order uuid, p_price numeric) RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  seen boolean;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_vendor::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT EXISTS (
    SELECT 1 FROM order_items WHERE order_id = p_order AND unit_price = p_price
  ) INTO seen;
  RESET ROLE;
  RETURN seen;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.vendor_over_stock(p_vendor uuid, p_order uuid) RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  seen integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_vendor::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*)::integer INTO seen
  FROM order_items
  WHERE order_id = p_order AND quantity > 4;
  RESET ROLE;
  RETURN seen;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.line_as(
  p_uid uuid,
  p_order uuid,
  p_product uuid,
  p_package uuid,
  OUT n integer,
  OUT price numeric,
  OUT qty integer
) RETURNS record
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*)::integer, min(unit_price), min(quantity)
    INTO n, price, qty
  FROM order_items
  WHERE order_id = p_order
    AND (p_product IS NULL OR product_id = p_product)
    AND (p_package IS NULL OR package_id = p_package);
  RESET ROLE;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.item_as(
  p_uid uuid,
  p_item uuid,
  OUT n integer,
  OUT price numeric,
  OUT qty integer,
  OUT subtotal numeric
) RETURNS record
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*)::integer, min(unit_price), min(quantity), min(order_items.subtotal)
    INTO n, price, qty, subtotal
  FROM order_items
  WHERE id = p_item;
  RESET ROLE;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.named_product_count(p_uid uuid, p_name text) RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  seen integer;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_uid::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*)::integer INTO seen
  FROM order_items oi
  JOIN store_products sp ON sp.id = oi.product_id
  WHERE sp.name = p_name;
  RESET ROLE;
  RETURN seen;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.try_set_total(p_buyer uuid, p_order uuid, p_total numeric) RETURNS boolean
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_buyer::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE orders SET total_amount = p_total WHERE id = p_order;
  RESET ROLE;
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RESET ROLE;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.try_delete_package(p_buyer uuid, p_order uuid, p_package uuid) RETURNS boolean
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_buyer::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  DELETE FROM order_items WHERE order_id = p_order AND package_id = p_package;
  RESET ROLE;
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RESET ROLE;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION test_api.try_zero_prices(p_buyer uuid, p_order uuid) RETURNS boolean
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_buyer::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE order_items SET unit_price = 0 WHERE order_id = p_order;
  RESET ROLE;
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RESET ROLE;
  RETURN true;
END;
$$;

-- Ground truth, read as the table owner, plus the listing owner's own select.
CREATE OR REPLACE FUNCTION test_api.assert_order(p_order uuid, p_label text) RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  line record;
  order_total numeric;
  line_sum numeric;
  vendor uuid;
  seen record;
BEGIN
  SELECT total_amount INTO order_total FROM orders WHERE id = p_order;
  SELECT coalesce(sum(subtotal), 0) INTO line_sum FROM order_items WHERE order_id = p_order;
  IF order_total IS DISTINCT FROM line_sum THEN
    PERFORM test_api.fail(p_label, format('total_amount %s is not the sum of stored subtotals %s', order_total, line_sum));
  END IF;

  FOR line IN
    SELECT oi.id, oi.item_type, oi.product_id, oi.package_id, oi.quantity, oi.unit_price, oi.subtotal,
           sp.price AS product_price, sp.stock_quantity, sp.is_available AS product_on, sp.store_id,
           vp.price AS package_price, vp.is_available AS package_on, vp.venue_type, vp.venue_id
    FROM order_items oi
    LEFT JOIN store_products sp ON sp.id = oi.product_id
    LEFT JOIN venue_packages vp ON vp.id = oi.package_id
    WHERE oi.order_id = p_order
  LOOP
    IF line.subtotal IS DISTINCT FROM (line.quantity * line.unit_price) THEN
      PERFORM test_api.fail(p_label, format('subtotal %s != quantity %s * unit_price %s', line.subtotal, line.quantity, line.unit_price));
    END IF;

    vendor := NULL;
    IF line.item_type = 'product' THEN
      IF line.product_id IS NULL OR line.product_price IS NULL OR line.product_on IS DISTINCT FROM true THEN
        PERFORM test_api.fail(p_label, 'stored a product line whose listing is missing or unavailable');
      ELSIF line.unit_price IS DISTINCT FROM line.product_price THEN
        PERFORM test_api.fail(p_label, format('stored product unit_price %s but catalog price is %s', line.unit_price, line.product_price));
      ELSIF line.quantity > line.stock_quantity THEN
        PERFORM test_api.fail(p_label, format('stored quantity %s above stock %s', line.quantity, line.stock_quantity));
      END IF;
      SELECT created_by INTO vendor FROM stores WHERE id = line.store_id;
    ELSIF line.item_type = 'package' THEN
      IF line.package_id IS NULL OR line.package_price IS NULL OR line.package_on IS DISTINCT FROM true THEN
        PERFORM test_api.fail(p_label, 'stored a package line whose listing is missing or unavailable');
      ELSIF line.unit_price IS DISTINCT FROM line.package_price THEN
        PERFORM test_api.fail(p_label, format('stored package unit_price %s but catalog price is %s', line.unit_price, line.package_price));
      END IF;
      IF line.venue_type = 'range' THEN
        SELECT created_by INTO vendor FROM ranges WHERE id = line.venue_id;
      ELSE
        SELECT created_by INTO vendor FROM clubs WHERE id = line.venue_id;
      END IF;
    ELSE
      PERFORM test_api.fail(p_label, format('stored unexpected item_type %s', line.item_type));
    END IF;

    IF vendor IS NOT NULL THEN
      SELECT * INTO seen FROM test_api.item_as(vendor, line.id);
      IF seen.n IS DISTINCT FROM 1
         OR seen.price IS DISTINCT FROM line.unit_price
         OR seen.qty IS DISTINCT FROM line.quantity
         OR seen.subtotal IS DISTINCT FROM line.subtotal THEN
        PERFORM test_api.fail(
          p_label,
          format('listing owner saw %s rows price %s qty %s instead of stored price %s qty %s', seen.n, seen.price, seen.qty, line.unit_price, line.quantity)
        );
      END IF;
    END IF;
  END LOOP;
END;
$$;

DO $$
#variable_conflict use_variable
DECLARE
  store_owner uuid := '11111111-1111-4111-8111-111111111111';
  range_owner uuid := '22222222-2222-4222-8222-222222222222';
  club_owner uuid := '33333333-3333-4333-8333-333333333333';
  buyer uuid := '44444444-4444-4444-8444-444444444444';
  other_buyer uuid := '55555555-5555-4555-8555-555555555555';
  stranger uuid := '66666666-6666-4666-8666-666666666666';
  store_id uuid;
  range_id uuid;
  club_id uuid;
  product_id uuid;
  other_product_id uuid;
  package_id uuid;
  other_package_id uuid;
  order_id uuid;
  rejected boolean;
  seen record;
BEGIN
  INSERT INTO auth.users (id) VALUES
    (store_owner), (range_owner), (club_owner), (buyer), (other_buyer), (stranger);

  PERFORM test_api.insert_profile(store_owner, 'store_owner', 'Store Owner');
  store_id := test_api.insert_store(store_owner);
  PERFORM test_api.insert_profile(range_owner, 'range_owner', 'Range Owner');
  range_id := test_api.insert_range(range_owner);
  PERFORM test_api.insert_profile(club_owner, 'club_owner', 'Club Owner');
  club_id := test_api.insert_club(club_owner);
  PERFORM test_api.insert_profile(buyer, 'buyer', 'Buyer');
  PERFORM test_api.insert_profile(other_buyer, 'other_buyer', 'Other Buyer');
  PERFORM test_api.insert_profile(stranger, 'stranger', 'Stranger');

  product_id := test_api.create_product(store_owner, store_id, 'Sight', 1500, 4, true);
  IF NOT test_api.sees_product(buyer, product_id, 1500) THEN
    PERFORM test_api.fail('buyer_reads_public_catalog', 'buyer could not read the available product id and price');
  END IF;

  order_id := test_api.open_order(buyer, 0);
  rejected := test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 0);
  PERFORM test_api.assert_order(order_id, 'product_zero_price');
  IF test_api.vendor_sees_price(store_owner, order_id, 0) THEN
    PERFORM test_api.fail('product_zero_price', 'store owner can read the buyer-chosen unit_price 0');
  END IF;
  IF NOT rejected THEN
    SELECT * INTO seen FROM test_api.line_as(buyer, order_id, product_id, NULL);
    IF seen.n = 1 AND seen.price IS DISTINCT FROM 1500 THEN
      PERFORM test_api.fail('product_zero_price', format('buyer line stored unit_price %s', seen.price));
    END IF;
  END IF;

  other_product_id := test_api.create_product(store_owner, store_id, 'Nock', 9, 20, true);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 9);
  PERFORM test_api.assert_order(order_id, 'product_price_from_other_listing');
  IF test_api.vendor_sees_price(store_owner, order_id, 9) THEN
    PERFORM test_api.fail('product_price_from_other_listing', 'store owner can read the other listing price on this product');
  END IF;

  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 1);
  PERFORM test_api.assert_order(order_id, 'product_arbitrary_client_price');
  IF test_api.vendor_sees_price(store_owner, order_id, 1) THEN
    PERFORM test_api.fail('product_arbitrary_client_price', 'store owner can read buyer-chosen unit_price 1');
  END IF;

  PERFORM test_api.set_product_price(store_owner, product_id, 1800);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 1500);
  PERFORM test_api.assert_order(order_id, 'product_price_at_insert');
  IF test_api.vendor_sees_price(store_owner, order_id, 1500) THEN
    PERFORM test_api.fail('product_price_at_insert', 'store owner can read the stale client price 1500');
  END IF;

  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 5, 1800);
  PERFORM test_api.assert_order(order_id, 'product_quantity_above_stock');
  IF (SELECT count(*) FROM order_items AS oi WHERE oi.order_id = order_id AND oi.product_id = product_id) <> 0 THEN
    PERFORM test_api.fail('product_quantity_above_stock', 'quantity above this product stock was stored');
  END IF;
  IF test_api.vendor_over_stock(store_owner, order_id) <> 0 THEN
    PERFORM test_api.fail('product_quantity_above_stock', 'store owner can read a quantity above stock');
  END IF;

  -- other_product_id has stock 20. Quantity 10 is legal only for that other product.
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 10, 1800);
  PERFORM test_api.assert_order(order_id, 'product_quantity_uses_other_stock');
  IF (SELECT count(*) FROM order_items AS oi WHERE oi.order_id = order_id AND oi.product_id = product_id) <> 0 THEN
    PERFORM test_api.fail('product_quantity_uses_other_stock', 'quantity was stored using another product''s stock');
  END IF;

  product_id := test_api.create_product(store_owner, store_id, 'Hidden sight', 400, 5, false);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 400);
  PERFORM test_api.assert_order(order_id, 'unavailable_product');
  IF (SELECT count(*) FROM order_items AS oi WHERE oi.order_id = order_id) <> 0 THEN
    PERFORM test_api.fail('unavailable_product', 'a line was stored for an unavailable product');
  END IF;
  IF test_api.vendor_sees_price(store_owner, order_id, 400) THEN
    PERFORM test_api.fail('unavailable_product', 'store owner can read a line for an unavailable product');
  END IF;

  order_id := test_api.open_order(buyer, 0);
  rejected := test_api.try_insert_item(buyer, order_id, 'product', '99999999-9999-4999-8999-999999999999', NULL, 1, 0);
  PERFORM test_api.assert_order(order_id, 'missing_product');
  IF NOT rejected THEN
    PERFORM test_api.fail('missing_product', 'insert of an unknown product id was stored');
  END IF;

  product_id := test_api.create_product(store_owner, store_id, 'Sold out', 800, 0, true);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 800);
  PERFORM test_api.assert_order(order_id, 'zero_stock_product');
  IF (SELECT count(*) FROM order_items AS oi WHERE oi.order_id = order_id) <> 0 THEN
    PERFORM test_api.fail('zero_stock_product', 'a line was stored for a product with no stock');
  END IF;

  package_id := test_api.create_package(range_owner, 'range', range_id, 'Lane hour', 750, true);
  IF NOT test_api.sees_package(buyer, package_id, 750) THEN
    PERFORM test_api.fail('buyer_reads_public_package', 'buyer could not read the available package');
  END IF;
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'package', NULL, package_id, 2, 0);
  PERFORM test_api.assert_order(order_id, 'range_package_zero_price');
  IF test_api.vendor_sees_price(range_owner, order_id, 0) THEN
    PERFORM test_api.fail('range_package_zero_price', 'range owner can read unit_price 0');
  END IF;

  other_package_id := test_api.create_package(range_owner, 'range', range_id, 'Short lane', 15, true);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'package', NULL, package_id, 1, 15);
  PERFORM test_api.assert_order(order_id, 'range_package_price_from_other_listing');
  IF test_api.vendor_sees_price(range_owner, order_id, 15) THEN
    PERFORM test_api.fail('range_package_price_from_other_listing', 'range owner can read the other package price');
  END IF;

  PERFORM test_api.set_package_price(range_owner, package_id, 900);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'package', NULL, package_id, 1, 750);
  PERFORM test_api.assert_order(order_id, 'range_package_price_at_insert');
  IF test_api.vendor_sees_price(range_owner, order_id, 750) THEN
    PERFORM test_api.fail('range_package_price_at_insert', 'range owner can read the stale client price 750');
  END IF;

  other_package_id := test_api.create_package(range_owner, 'range', range_id, 'Closed lane', 750, false);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'package', NULL, other_package_id, 1, 0);
  PERFORM test_api.assert_order(order_id, 'unavailable_package');
  IF (SELECT count(*) FROM order_items AS oi WHERE oi.order_id = order_id) <> 0 THEN
    PERFORM test_api.fail('unavailable_package', 'a line was stored for an unavailable package');
  END IF;

  order_id := test_api.open_order(buyer, 0);
  rejected := test_api.try_insert_item(buyer, order_id, 'package', NULL, '88888888-8888-4888-8888-888888888888', 1, 0);
  PERFORM test_api.assert_order(order_id, 'missing_package');
  IF NOT rejected THEN
    PERFORM test_api.fail('missing_package', 'insert of an unknown package id was stored');
  END IF;

  package_id := test_api.create_package(club_owner, 'club', club_id, 'Coaching', 2200, true);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'package', NULL, package_id, 1, 0);
  PERFORM test_api.assert_order(order_id, 'club_package_zero_price');
  IF test_api.vendor_sees_price(club_owner, order_id, 0) THEN
    PERFORM test_api.fail('club_package_zero_price', 'club owner can read unit_price 0');
  END IF;

  product_id := test_api.create_product(store_owner, store_id, 'Riser', 500, 5, true);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'product', product_id, package_id, 1, 2200);
  PERFORM test_api.assert_order(order_id, 'product_line_uses_package_price');
  IF test_api.vendor_sees_price(store_owner, order_id, 2200) THEN
    PERFORM test_api.fail('product_line_uses_package_price', 'store owner can read the package price on the product line');
  END IF;

  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_insert_item(buyer, order_id, 'package', product_id, package_id, 1, 500);
  PERFORM test_api.assert_order(order_id, 'package_line_uses_product_price');
  IF test_api.vendor_sees_price(club_owner, order_id, 500) THEN
    PERFORM test_api.fail('package_line_uses_product_price', 'club owner can read the product price on the package line');
  END IF;

  other_product_id := test_api.create_product(store_owner, store_id, 'Rest', 40, 6, true);
  order_id := test_api.open_order(buyer, 0);
  PERFORM test_api.try_bulk_insert(buyer, order_id, product_id, other_product_id);
  PERFORM test_api.assert_order(order_id, 'bulk_insert_client_prices');
  IF test_api.vendor_sees_price(store_owner, order_id, 0) OR test_api.vendor_sees_price(store_owner, order_id, 1) THEN
    PERFORM test_api.fail('bulk_insert_client_prices', 'store owner can read a buyer-chosen bulk price');
  END IF;

  product_id := test_api.create_product(store_owner, store_id, 'Tab', 120, 5, true);
  package_id := test_api.create_package(range_owner, 'range', range_id, 'Open lane', 80, true);
  order_id := test_api.open_order(buyer, 0);
  rejected := test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 2, 120);
  IF rejected THEN
    PERFORM test_api.fail('legal_product_checkout', 'in-stock product at the catalog price was rejected');
  END IF;
  rejected := test_api.try_insert_item(buyer, order_id, 'package', NULL, package_id, 1, 80);
  IF rejected THEN
    PERFORM test_api.fail('legal_package_checkout', 'available package at the catalog price was rejected');
  END IF;
  PERFORM test_api.assert_order(order_id, 'legal_checkout_total');
  SELECT * INTO seen FROM test_api.line_as(store_owner, order_id, product_id, NULL);
  IF seen.n IS DISTINCT FROM 1 OR seen.price IS DISTINCT FROM 120 OR seen.qty IS DISTINCT FROM 2 THEN
    PERFORM test_api.fail('legal_product_checkout', format('store owner saw count %s price %s qty %s', seen.n, seen.price, seen.qty));
  END IF;
  SELECT * INTO seen FROM test_api.line_as(range_owner, order_id, NULL, package_id);
  IF seen.n IS DISTINCT FROM 1 OR seen.price IS DISTINCT FROM 80 OR seen.qty IS DISTINCT FROM 1 THEN
    PERFORM test_api.fail('legal_package_checkout', format('range owner saw count %s price %s qty %s', seen.n, seen.price, seen.qty));
  END IF;

  PERFORM test_api.try_set_total(buyer, order_id, 0);
  PERFORM test_api.assert_order(order_id, 'buyer_rewrite_order_total');

  PERFORM test_api.try_delete_package(buyer, order_id, package_id);
  PERFORM test_api.assert_order(order_id, 'total_after_line_delete');

  PERFORM test_api.try_zero_prices(buyer, order_id);
  PERFORM test_api.assert_order(order_id, 'buyer_rewrite_unit_price');
  IF test_api.vendor_sees_price(store_owner, order_id, 0) THEN
    PERFORM test_api.fail('buyer_rewrite_unit_price', 'store owner can read a rewritten unit_price 0');
  END IF;

  order_id := test_api.open_order(other_buyer, 0);
  product_id := test_api.create_product(store_owner, store_id, 'String', 30, 5, true);
  rejected := test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 30);
  IF NOT rejected THEN
    PERFORM test_api.fail('other_users_order', 'buyer inserted a line into someone else''s order');
  END IF;
  PERFORM test_api.assert_order(order_id, 'other_users_order');

  order_id := test_api.open_order(buyer, 0);
  UPDATE orders SET status = 'confirmed' WHERE id = order_id;
  rejected := test_api.try_insert_item(buyer, order_id, 'product', product_id, NULL, 1, 30);
  IF NOT rejected THEN
    PERFORM test_api.fail('non_pending_order', 'buyer inserted a line into a confirmed order');
  END IF;
  IF (SELECT count(*) FROM order_items AS oi WHERE oi.order_id = order_id) <> 0 THEN
    PERFORM test_api.fail('non_pending_order', 'confirmed order has a line item');
  END IF;

  IF test_api.named_product_count(stranger, 'Tab') <> 0 THEN
    PERFORM test_api.fail('stranger_cannot_read_lines', 'stranger read a line item');
  END IF;
END;
$$;

DO $$
DECLARE
  msg text;
BEGIN
  IF EXISTS (SELECT 1 FROM test_api.failures) THEN
    SELECT string_agg(test_name || ': ' || detail, E'\n' ORDER BY test_name)
      INTO msg
    FROM test_api.failures;
    RAISE EXCEPTION E'order client price tests failed\n%', msg;
  END IF;
END;
$$;
