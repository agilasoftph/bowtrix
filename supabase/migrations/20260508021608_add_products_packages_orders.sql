/*
  # Add Products, Packages, Orders, and Order Items

  ## New Tables

  ### store_products
  - Products listed by stores (equipment, accessories, etc.)
  - Managed by store owners and assigned managers

  ### venue_packages
  - Packages offered by ranges and clubs (lane time, memberships, coaching sessions)
  - Polymorphic: venue_type = 'range' | 'club'

  ### orders
  - Customer orders with status tracking
  - Status: pending, confirmed, cancelled, completed

  ### order_items
  - Line items referencing either a store_product or venue_package

  ## Security
  - RLS enabled on all four tables
  - Owners manage their own listings; members browse and order
*/

-- Store products
CREATE TABLE IF NOT EXISTS store_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text DEFAULT '',
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  category text DEFAULT '',
  image_url text DEFAULT '',
  stock_quantity integer DEFAULT 0 CHECK (stock_quantity >= 0),
  is_available boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE store_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view available store products"
  ON store_products FOR SELECT
  TO authenticated
  USING (
    is_available = true
    OR EXISTS (SELECT 1 FROM stores WHERE stores.id = store_products.store_id AND stores.created_by = auth.uid())
    OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'store' AND venue_assignments.venue_id = store_products.store_id AND venue_assignments.user_id = auth.uid())
  );

CREATE POLICY "Store owners can insert products"
  ON store_products FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM stores WHERE stores.id = store_id AND stores.created_by = auth.uid())
    OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'store' AND venue_assignments.venue_id = store_id AND venue_assignments.user_id = auth.uid())
  );

CREATE POLICY "Store owners can update products"
  ON store_products FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM stores WHERE stores.id = store_products.store_id AND stores.created_by = auth.uid())
    OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'store' AND venue_assignments.venue_id = store_products.store_id AND venue_assignments.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM stores WHERE stores.id = store_id AND stores.created_by = auth.uid())
    OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'store' AND venue_assignments.venue_id = store_id AND venue_assignments.user_id = auth.uid())
  );

CREATE POLICY "Store owners can delete products"
  ON store_products FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM stores WHERE stores.id = store_products.store_id AND stores.created_by = auth.uid())
    OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'store' AND venue_assignments.venue_id = store_products.store_id AND venue_assignments.user_id = auth.uid())
  );

CREATE INDEX IF NOT EXISTS idx_store_products_store_id ON store_products(store_id);

-- Venue packages (ranges and clubs)
CREATE TABLE IF NOT EXISTS venue_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_type text NOT NULL CHECK (venue_type IN ('range', 'club')),
  venue_id uuid NOT NULL,
  name text NOT NULL,
  description text DEFAULT '',
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  duration_minutes integer DEFAULT NULL,
  max_participants integer DEFAULT NULL,
  is_available boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE venue_packages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view available venue packages"
  ON venue_packages FOR SELECT
  TO authenticated
  USING (
    is_available = true
    OR (venue_type = 'range' AND (
      EXISTS (SELECT 1 FROM ranges WHERE ranges.id = venue_packages.venue_id AND ranges.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'range' AND venue_assignments.venue_id = venue_packages.venue_id AND venue_assignments.user_id = auth.uid())
    ))
    OR (venue_type = 'club' AND (
      EXISTS (SELECT 1 FROM clubs WHERE clubs.id = venue_packages.venue_id AND clubs.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'club' AND venue_assignments.venue_id = venue_packages.venue_id AND venue_assignments.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM club_members WHERE club_members.club_id = venue_packages.venue_id AND club_members.user_id = auth.uid() AND club_members.status = 'approved' AND club_members.role IN ('admin', 'officer'))
    ))
  );

CREATE POLICY "Venue owners can insert packages"
  ON venue_packages FOR INSERT
  TO authenticated
  WITH CHECK (
    (venue_type = 'range' AND (
      EXISTS (SELECT 1 FROM ranges WHERE ranges.id = venue_id AND ranges.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'range' AND venue_assignments.venue_id = venue_id AND venue_assignments.user_id = auth.uid())
    )) OR
    (venue_type = 'club' AND (
      EXISTS (SELECT 1 FROM clubs WHERE clubs.id = venue_id AND clubs.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'club' AND venue_assignments.venue_id = venue_id AND venue_assignments.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM club_members WHERE club_members.club_id = venue_id AND club_members.user_id = auth.uid() AND club_members.status = 'approved' AND club_members.role IN ('admin', 'officer'))
    ))
  );

CREATE POLICY "Venue owners can update packages"
  ON venue_packages FOR UPDATE
  TO authenticated
  USING (
    (venue_type = 'range' AND (
      EXISTS (SELECT 1 FROM ranges WHERE ranges.id = venue_packages.venue_id AND ranges.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'range' AND venue_assignments.venue_id = venue_packages.venue_id AND venue_assignments.user_id = auth.uid())
    )) OR
    (venue_type = 'club' AND (
      EXISTS (SELECT 1 FROM clubs WHERE clubs.id = venue_packages.venue_id AND clubs.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'club' AND venue_assignments.venue_id = venue_packages.venue_id AND venue_assignments.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM club_members WHERE club_members.club_id = venue_packages.venue_id AND club_members.user_id = auth.uid() AND club_members.status = 'approved' AND club_members.role IN ('admin', 'officer'))
    ))
  )
  WITH CHECK (
    (venue_type = 'range' AND (
      EXISTS (SELECT 1 FROM ranges WHERE ranges.id = venue_id AND ranges.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'range' AND venue_assignments.venue_id = venue_id AND venue_assignments.user_id = auth.uid())
    )) OR
    (venue_type = 'club' AND (
      EXISTS (SELECT 1 FROM clubs WHERE clubs.id = venue_id AND clubs.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'club' AND venue_assignments.venue_id = venue_id AND venue_assignments.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM club_members WHERE club_members.club_id = venue_id AND club_members.user_id = auth.uid() AND club_members.status = 'approved' AND club_members.role IN ('admin', 'officer'))
    ))
  );

CREATE POLICY "Venue owners can delete packages"
  ON venue_packages FOR DELETE
  TO authenticated
  USING (
    (venue_type = 'range' AND (
      EXISTS (SELECT 1 FROM ranges WHERE ranges.id = venue_packages.venue_id AND ranges.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'range' AND venue_assignments.venue_id = venue_packages.venue_id AND venue_assignments.user_id = auth.uid())
    )) OR
    (venue_type = 'club' AND (
      EXISTS (SELECT 1 FROM clubs WHERE clubs.id = venue_packages.venue_id AND clubs.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM venue_assignments WHERE venue_assignments.venue_type = 'club' AND venue_assignments.venue_id = venue_packages.venue_id AND venue_assignments.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM club_members WHERE club_members.club_id = venue_packages.venue_id AND club_members.user_id = auth.uid() AND club_members.status = 'approved' AND club_members.role IN ('admin', 'officer'))
    ))
  );

CREATE INDEX IF NOT EXISTS idx_venue_packages_venue ON venue_packages(venue_type, venue_id);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  total_amount numeric(10,2) NOT NULL DEFAULT 0,
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own orders"
  ON orders FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can insert own orders"
  ON orders FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own orders"
  ON orders FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

-- Order items
CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_type text NOT NULL CHECK (item_type IN ('product', 'package')),
  product_id uuid REFERENCES store_products(id) ON DELETE SET NULL,
  package_id uuid REFERENCES venue_packages(id) ON DELETE SET NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  subtotal numeric(10,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own order items"
  ON order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM orders WHERE orders.id = order_items.order_id AND orders.user_id = auth.uid())
  );

CREATE POLICY "Users can insert order items into own pending orders"
  ON order_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM orders WHERE orders.id = order_id AND orders.user_id = auth.uid() AND orders.status = 'pending')
  );

CREATE POLICY "Users can delete order items from own pending orders"
  ON order_items FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM orders WHERE orders.id = order_items.order_id AND orders.user_id = auth.uid() AND orders.status = 'pending')
  );

CREATE POLICY "Vendors can view order items for their listings"
  ON order_items FOR SELECT
  TO authenticated
  USING (
    (item_type = 'product' AND EXISTS (
      SELECT 1 FROM store_products sp
      JOIN stores s ON s.id = sp.store_id
      WHERE sp.id = order_items.product_id AND s.created_by = auth.uid()
    )) OR
    (item_type = 'package' AND EXISTS (
      SELECT 1 FROM venue_packages vp
      LEFT JOIN ranges r ON r.id = vp.venue_id AND vp.venue_type = 'range'
      LEFT JOIN clubs c ON c.id = vp.venue_id AND vp.venue_type = 'club'
      WHERE vp.id = order_items.package_id
        AND (r.created_by = auth.uid() OR c.created_by = auth.uid())
    ))
  );

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
