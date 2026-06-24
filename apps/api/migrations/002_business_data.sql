CREATE TABLE IF NOT EXISTS business_datasets (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  dataset_type TEXT NOT NULL,
  source_file_name TEXT NOT NULL,
  uploaded_by TEXT REFERENCES users(id),
  row_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales_records (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  dataset_id TEXT REFERENCES business_datasets(id) ON DELETE CASCADE,
  sale_date TEXT,
  invoice_id TEXT,
  showroom TEXT,
  customer_id TEXT,
  category TEXT,
  sub_category TEXT,
  product_type TEXT,
  metal TEXT,
  diamond_weight REAL,
  gross_weight REAL,
  net_weight REAL,
  quantity REAL,
  sale_amount REAL,
  discount REAL,
  making_charge REAL,
  salesperson TEXT,
  vendor TEXT,
  stock_item_id TEXT,
  raw_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_records (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  dataset_id TEXT REFERENCES business_datasets(id) ON DELETE CASCADE,
  stock_item_id TEXT,
  category TEXT,
  sub_category TEXT,
  showroom TEXT,
  vendor TEXT,
  purchase_date TEXT,
  age_days REAL,
  cost REAL,
  mrp REAL,
  status TEXT,
  last_movement_date TEXT,
  raw_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kitty_records (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  dataset_id TEXT REFERENCES business_datasets(id) ON DELETE CASCADE,
  customer_id TEXT,
  plan_name TEXT,
  start_date TEXT,
  installment_amount REAL,
  paid_months REAL,
  pending_months REAL,
  maturity_date TEXT,
  converted_to_purchase INTEGER,
  purchase_amount REAL,
  raw_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_records (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  dataset_id TEXT REFERENCES business_datasets(id) ON DELETE CASCADE,
  customer_id TEXT,
  name TEXT,
  phone TEXT,
  city TEXT,
  showroom TEXT,
  first_purchase_date TEXT,
  last_purchase_date TEXT,
  total_purchase_amount REAL,
  visit_count REAL,
  raw_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sales_date ON sales_records(sale_date);
CREATE INDEX IF NOT EXISTS idx_sales_showroom ON sales_records(showroom);
CREATE INDEX IF NOT EXISTS idx_sales_category ON sales_records(category);
CREATE INDEX IF NOT EXISTS idx_stock_category_status ON stock_records(category, status);
CREATE INDEX IF NOT EXISTS idx_stock_showroom ON stock_records(showroom);
CREATE INDEX IF NOT EXISTS idx_kitty_customer ON kitty_records(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_id ON customer_records(customer_id);
