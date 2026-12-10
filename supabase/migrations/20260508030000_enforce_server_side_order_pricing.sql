/*
  # Enforce server-side order pricing

  Line items used to store whatever unit_price and quantity the browser sent,
  and orders.total_amount was whatever the browser computed.

  - order_items: a BEFORE INSERT trigger loads the listing named by the line,
    rejects it when it is missing or unavailable, rejects product quantities
    above stock_quantity (counting other lines for the same product in the
    same order), and overwrites unit_price with the catalog price.
  - order_items: pricing columns cannot be changed after insert, except for the
    ON DELETE SET NULL of a removed listing.
  - orders: total_amount is always the sum of the order's line subtotals.
*/

CREATE OR REPLACE FUNCTION public.order_items_apply_catalog_price()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  listing_price numeric(10,2);
  listing_stock integer;
  listing_available boolean;
  already_ordered integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.order_id IS NOT DISTINCT FROM OLD.order_id
       AND NEW.item_type IS NOT DISTINCT FROM OLD.item_type
       AND NEW.quantity IS NOT DISTINCT FROM OLD.quantity
       AND NEW.unit_price IS NOT DISTINCT FROM OLD.unit_price
       AND (NEW.product_id IS NOT DISTINCT FROM OLD.product_id OR NEW.product_id IS NULL)
       AND (NEW.package_id IS NOT DISTINCT FROM OLD.package_id OR NEW.package_id IS NULL) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'order items cannot be changed after they are placed'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Serialize line inserts per order so the stock check below sees every line.
  PERFORM 1 FROM orders WHERE id = NEW.order_id FOR UPDATE;

  IF NEW.item_type = 'product' THEN
    IF NEW.product_id IS NULL OR NEW.package_id IS NOT NULL THEN
      RAISE EXCEPTION 'a product line must reference exactly one product'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT price, stock_quantity, is_available
      INTO listing_price, listing_stock, listing_available
    FROM store_products
    WHERE id = NEW.product_id;

    IF NOT FOUND OR listing_available IS NOT TRUE THEN
      RAISE EXCEPTION 'product is not available'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT coalesce(sum(quantity), 0)::integer INTO already_ordered
    FROM order_items
    WHERE order_id = NEW.order_id AND product_id = NEW.product_id;

    IF NEW.quantity + already_ordered > coalesce(listing_stock, 0) THEN
      RAISE EXCEPTION 'requested quantity exceeds available stock'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.item_type = 'package' THEN
    IF NEW.package_id IS NULL OR NEW.product_id IS NOT NULL THEN
      RAISE EXCEPTION 'a package line must reference exactly one package'
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT price, is_available
      INTO listing_price, listing_available
    FROM venue_packages
    WHERE id = NEW.package_id;

    IF NOT FOUND OR listing_available IS NOT TRUE THEN
      RAISE EXCEPTION 'package is not available'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    RAISE EXCEPTION 'unknown order item type'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.unit_price := listing_price;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.order_items_apply_catalog_price() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS order_items_apply_catalog_price ON order_items;
CREATE TRIGGER order_items_apply_catalog_price
  BEFORE INSERT OR UPDATE ON order_items
  FOR EACH ROW EXECUTE FUNCTION public.order_items_apply_catalog_price();

CREATE OR REPLACE FUNCTION public.orders_compute_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.total_amount := 0;
  ELSE
    SELECT coalesce(sum(subtotal), 0) INTO NEW.total_amount
    FROM order_items
    WHERE order_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.orders_compute_total() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_compute_total ON orders;
CREATE TRIGGER orders_compute_total
  BEFORE INSERT OR UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_compute_total();

CREATE OR REPLACE FUNCTION public.order_items_refresh_order_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- orders_compute_total recalculates total_amount on this update.
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    UPDATE orders SET total_amount = 0 WHERE id = OLD.order_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    UPDATE orders SET total_amount = 0 WHERE id = NEW.order_id;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.order_items_refresh_order_total() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS order_items_refresh_order_total ON order_items;
CREATE TRIGGER order_items_refresh_order_total
  AFTER INSERT OR UPDATE OR DELETE ON order_items
  FOR EACH ROW EXECUTE FUNCTION public.order_items_refresh_order_total();
