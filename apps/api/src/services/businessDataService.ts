import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import xlsx from '../utils/xlsx.js';
import fs from 'node:fs/promises';
import { query, withTransaction } from '../db.js';
import type { AuthUser } from '../types.js';
import { auditLog } from './auditService.js';

type DatasetType = 'sales' | 'stock' | 'kitty' | 'customers';

const aliases: Record<string, string[]> = {
  sale_date: ['date', 'sale_date', 'bill_date', 'invoice_date', 'created_at'],
  invoice_id: ['invoice_id', 'invoice', 'bill_no', 'bill_number', 'voucher_no'],
  showroom: ['showroom', 'store', 'branch', 'location'],
  customer_id: ['customer_id', 'cust_id', 'customer_code', 'mobile', 'phone'],
  category: ['category', 'item_category', 'product_category', 'department'],
  sub_category: ['sub_category', 'subcategory', 'sub cat', 'collection'],
  product_type: ['product_type', 'item_type', 'type', 'design_type'],
  metal: ['metal', 'metal_type'],
  diamond_weight: ['diamond_weight', 'dia_wt', 'diamond_wt', 'carat', 'ct'],
  gross_weight: ['gross_weight', 'gross_wt', 'gwt'],
  net_weight: ['net_weight', 'net_wt', 'nwt'],
  quantity: ['quantity', 'qty', 'pcs'],
  sale_amount: ['sale_amount', 'amount', 'net_amount', 'total', 'bill_amount', 'sales'],
  discount: ['discount', 'disc'],
  making_charge: ['making_charge', 'making', 'mc', 'making_amt'],
  salesperson: ['salesperson', 'sales_staff', 'rso', 'staff', 'employee'],
  vendor: ['vendor', 'supplier'],
  stock_item_id: ['stock_item_id', 'item_id', 'sku', 'barcode', 'tag_no'],
  purchase_date: ['purchase_date', 'inward_date'],
  age_days: ['age_days', 'ageing', 'aging_days', 'days_old'],
  cost: ['cost', 'purchase_cost', 'landing_cost'],
  mrp: ['mrp', 'price', 'tag_price'],
  status: ['status', 'stock_status'],
  last_movement_date: ['last_movement_date', 'last_sale_date', 'last_transfer_date'],
  plan_name: ['plan_name', 'kitty_plan', 'scheme'],
  start_date: ['start_date', 'scheme_start'],
  installment_amount: ['installment_amount', 'installment', 'monthly_amount'],
  paid_months: ['paid_months', 'months_paid'],
  pending_months: ['pending_months', 'months_pending'],
  maturity_date: ['maturity_date', 'mature_date'],
  converted_to_purchase: ['converted_to_purchase', 'converted', 'purchase_done'],
  purchase_amount: ['purchase_amount', 'conversion_amount'],
  name: ['name', 'customer_name'],
  phone: ['phone', 'mobile', 'contact'],
  city: ['city', 'town'],
  first_purchase_date: ['first_purchase_date', 'first_bill_date'],
  last_purchase_date: ['last_purchase_date', 'last_bill_date'],
  total_purchase_amount: ['total_purchase_amount', 'lifetime_value', 'ltv'],
  visit_count: ['visit_count', 'visits', 'footfall_count']
};

export async function importBusinessDataset(input: {
  filePath: string;
  originalName: string;
  datasetType: DatasetType;
  user: AuthUser;
}) {
  const rows = await readRows(input.filePath, input.originalName);
  const dataset = await withTransaction(async (client) => {
    const created = await client.query<{ id: string }>(
      `INSERT INTO business_datasets(dataset_type, source_file_name, uploaded_by, row_count)
       VALUES ($1,$2,$3,$4)
       RETURNING id`,
      [input.datasetType, input.originalName, input.user.id, rows.length]
    );
    const datasetId = created.rows[0].id;
    for (const row of rows) {
      await insertTypedRow(client, input.datasetType, datasetId, row);
    }
    return { id: datasetId, rowCount: rows.length };
  });

  await auditLog({
    actorUserId: input.user.id,
    action: 'business_dataset.imported',
    resourceType: input.datasetType,
    resourceId: dataset.id,
    metadata: { sourceFileName: input.originalName, rowCount: dataset.rowCount }
  });

  return dataset;
}

export function requiredColumns() {
  return {
    sales: ['date', 'invoice_id', 'showroom', 'customer_id', 'category', 'sale_amount', 'quantity', 'salesperson', 'stock_item_id'],
    stock: ['stock_item_id', 'category', 'showroom', 'vendor', 'purchase_date', 'age_days', 'cost', 'mrp', 'status'],
    kitty: ['customer_id', 'plan_name', 'start_date', 'installment_amount', 'paid_months', 'pending_months', 'maturity_date', 'converted_to_purchase'],
    customers: ['customer_id', 'name', 'phone', 'city', 'showroom', 'first_purchase_date', 'last_purchase_date', 'total_purchase_amount']
  };
}

async function readRows(filePath: string, originalName: string) {
  const extension = path.extname(originalName).toLowerCase();
  if (extension === '.csv') {
    return parseCsv(await fs.readFile(filePath, 'utf8'), { columns: true, skip_empty_lines: true }) as Record<string, unknown>[];
  }
  if (extension === '.xlsx' || extension === '.xls') {
    const workbook = xlsx.readFile(filePath);
    return workbook.SheetNames.flatMap((sheetName) =>
      xlsx.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName] ?? {}).map((row) => ({ ...row, sheet_name: sheetName }))
    );
  }
  throw new Error('Business data upload supports CSV, XLS, and XLSX files.');
}

async function insertTypedRow(client: { query: typeof query }, type: DatasetType, datasetId: string, row: Record<string, unknown>) {
  const get = (name: string) => pick(row, name);
  const raw = JSON.stringify(row);
  if (type === 'sales') {
    await client.query(
      `INSERT INTO sales_records(dataset_id,sale_date,invoice_id,showroom,customer_id,category,sub_category,product_type,metal,diamond_weight,gross_weight,net_weight,quantity,sale_amount,discount,making_charge,salesperson,vendor,stock_item_id,raw_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [datasetId, asDate(get('sale_date')), asText(get('invoice_id')), asText(get('showroom')), asText(get('customer_id')), asText(get('category')), asText(get('sub_category')), asText(get('product_type')), asText(get('metal')), asNumber(get('diamond_weight')), asNumber(get('gross_weight')), asNumber(get('net_weight')), asNumber(get('quantity')), asNumber(get('sale_amount')), asNumber(get('discount')), asNumber(get('making_charge')), asText(get('salesperson')), asText(get('vendor')), asText(get('stock_item_id')), raw]
    );
  } else if (type === 'stock') {
    await client.query(
      `INSERT INTO stock_records(dataset_id,stock_item_id,category,sub_category,showroom,vendor,purchase_date,age_days,cost,mrp,status,last_movement_date,raw_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [datasetId, asText(get('stock_item_id')), asText(get('category')), asText(get('sub_category')), asText(get('showroom')), asText(get('vendor')), asDate(get('purchase_date')), asNumber(get('age_days')), asNumber(get('cost')), asNumber(get('mrp')), asText(get('status')), asDate(get('last_movement_date')), raw]
    );
  } else if (type === 'kitty') {
    await client.query(
      `INSERT INTO kitty_records(dataset_id,customer_id,plan_name,start_date,installment_amount,paid_months,pending_months,maturity_date,converted_to_purchase,purchase_amount,raw_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [datasetId, asText(get('customer_id')), asText(get('plan_name')), asDate(get('start_date')), asNumber(get('installment_amount')), asNumber(get('paid_months')), asNumber(get('pending_months')), asDate(get('maturity_date')), asBooleanNumber(get('converted_to_purchase')), asNumber(get('purchase_amount')), raw]
    );
  } else {
    await client.query(
      `INSERT INTO customer_records(dataset_id,customer_id,name,phone,city,showroom,first_purchase_date,last_purchase_date,total_purchase_amount,visit_count,raw_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [datasetId, asText(get('customer_id')), asText(get('name')), asText(get('phone')), asText(get('city')), asText(get('showroom')), asDate(get('first_purchase_date')), asDate(get('last_purchase_date')), asNumber(get('total_purchase_amount')), asNumber(get('visit_count')), raw]
    );
  }
}

function pick(row: Record<string, unknown>, canonical: string) {
  const normalized = new Map(Object.entries(row).map(([key, value]) => [normalizeKey(key), value]));
  for (const alias of aliases[canonical] ?? [canonical]) {
    const value = normalized.get(normalizeKey(alias));
    if (value !== undefined && value !== '') return value;
  }
  return null;
}

function normalizeKey(key: string) {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function asText(value: unknown) {
  return value === null || value === undefined ? null : String(value).trim();
}

function asNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function asDate(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    const parsed = xlsx.SSF.parse_date_code(value);
    if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
  }
  const text = String(value).trim();
  const dayFirst = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dayFirst) {
    const [, day, month, year] = dayFirst;
    if (Number(month) <= 12 && Number(day) <= 31) return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function asBooleanNumber(value: unknown) {
  const text = String(value ?? '').toLowerCase().trim();
  if (['1', 'yes', 'true', 'y', 'converted', 'done'].includes(text)) return 1;
  if (['0', 'no', 'false', 'n', 'pending'].includes(text)) return 0;
  return null;
}
