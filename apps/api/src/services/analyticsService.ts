import { query } from '../db.js';
import type { AuthUser } from '../types.js';
import { auditLog } from './auditService.js';

type AnalyticsTemplate = {
  description: string;
  sql: string;
  parameters: string[];
  source: string;
};

const templates: Record<string, AnalyticsTemplate> = {
  leads_by_city: {
    description: 'Lead count grouped by city.',
    parameters: ['fromDate', 'toDate'],
    source: 'leads table',
    sql: `
      SELECT COALESCE(city, 'Unknown') AS city, count(*) AS leads
      FROM leads
      WHERE date(created_at) >= date($1) AND date(created_at) <= date($2)
      GROUP BY city
      ORDER BY leads DESC
      LIMIT 50
    `
  },
  leads_by_interest: {
    description: 'Lead count grouped by jewellery interest category.',
    parameters: ['fromDate', 'toDate'],
    source: 'leads table',
    sql: `
      SELECT COALESCE(interest_category, 'Unknown') AS interest_category, count(*) AS leads
      FROM leads
      WHERE date(created_at) >= date($1) AND date(created_at) <= date($2)
      GROUP BY interest_category
      ORDER BY leads DESC
      LIMIT 50
    `
  },
  sales_by_showroom: {
    description: 'Sales amount and quantity grouped by showroom.',
    parameters: ['fromDate', 'toDate'],
    source: 'sales_records table',
    sql: `
      SELECT COALESCE(showroom, 'Unknown') AS showroom,
             ROUND(SUM(COALESCE(sale_amount, 0)), 2) AS sales_amount,
             ROUND(SUM(COALESCE(quantity, 0)), 2) AS quantity,
             COUNT(*) AS rows
      FROM sales_records
      WHERE date(sale_date) >= date($1) AND date(sale_date) <= date($2)
      GROUP BY showroom
      ORDER BY sales_amount DESC
      LIMIT 50
    `
  },
  sales_by_category: {
    description: 'Sales amount and quantity grouped by jewellery category.',
    parameters: ['fromDate', 'toDate'],
    source: 'sales_records table',
    sql: `
      SELECT COALESCE(category, 'Unknown') AS category,
             ROUND(SUM(COALESCE(sale_amount, 0)), 2) AS sales_amount,
             ROUND(SUM(COALESCE(quantity, 0)), 2) AS quantity,
             COUNT(*) AS rows
      FROM sales_records
      WHERE date(sale_date) >= date($1) AND date(sale_date) <= date($2)
      GROUP BY category
      ORDER BY sales_amount DESC
      LIMIT 50
    `
  },
  diamond_sales_trend: {
    description: 'Monthly sales trend for diamond-related categories and products.',
    parameters: ['fromDate', 'toDate'],
    source: 'sales_records table',
    sql: `
      SELECT substr(COALESCE(sale_date, 'Unknown'), 1, 7) AS month,
             ROUND(SUM(COALESCE(sale_amount, 0)), 2) AS sales_amount,
             ROUND(SUM(COALESCE(diamond_weight, 0)), 3) AS diamond_weight,
             COUNT(*) AS rows
      FROM sales_records
      WHERE (category LIKE '%diamond%' OR product_type LIKE '%diamond%' OR metal LIKE '%diamond%')
        AND date(sale_date) >= date($1) AND date(sale_date) <= date($2)
      GROUP BY month
      ORDER BY month
      LIMIT 120
    `
  },
  slow_moving_stock: {
    description: 'Old or inactive stock sorted by age and value.',
    parameters: ['fromDate', 'toDate'],
    source: 'stock_records table',
    sql: `
      SELECT stock_item_id, showroom, category, vendor, age_days, cost, mrp, status, last_movement_date
      FROM stock_records
      WHERE date(COALESCE(last_movement_date, purchase_date)) >= date($1)
        AND date(COALESCE(last_movement_date, purchase_date)) <= date($2)
      ORDER BY COALESCE(age_days, 0) DESC, COALESCE(mrp, cost, 0) DESC
      LIMIT 50
    `
  },
  kitty_conversion: {
    description: 'Savings scheme conversion and purchase value summary.',
    parameters: ['fromDate', 'toDate'],
    source: 'Savings scheme records',
    sql: `
      SELECT COALESCE(plan_name, 'Unknown') AS plan_name,
             COUNT(*) AS customers,
             SUM(CASE WHEN converted_to_purchase = 1 THEN 1 ELSE 0 END) AS converted_customers,
             ROUND(100.0 * SUM(CASE WHEN converted_to_purchase = 1 THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS conversion_rate,
             ROUND(SUM(COALESCE(purchase_amount, 0)), 2) AS purchase_amount
      FROM kitty_records
      WHERE date(start_date) >= date($1) AND date(start_date) <= date($2)
      GROUP BY plan_name
      ORDER BY converted_customers DESC
      LIMIT 50
    `
  },
  top_customers: {
    description: 'Top customers by known lifetime purchase amount.',
    parameters: ['fromDate', 'toDate'],
    source: 'customer_records table',
    sql: `
      SELECT customer_id, name, city, showroom,
             ROUND(COALESCE(total_purchase_amount, 0), 2) AS total_purchase_amount,
             visit_count,
             first_purchase_date,
             last_purchase_date
      FROM customer_records
      WHERE date(last_purchase_date) >= date($1) AND date(last_purchase_date) <= date($2)
      ORDER BY COALESCE(total_purchase_amount, 0) DESC
      LIMIT 50
    `
  }
};

export async function analyticsSummary() {
  const result = await query(`
    SELECT
      (SELECT count(*) FROM documents WHERE is_active = 1) AS active_documents,
      (SELECT count(*) FROM document_chunks WHERE is_active = 1) AS active_chunks,
      (SELECT count(*) FROM leads) AS total_leads,
      (SELECT count(*) FROM ingestion_jobs WHERE status = 'failed') AS failed_ingestions,
      (SELECT count(*) FROM sales_records) AS sales_rows,
      (SELECT count(*) FROM stock_records) AS stock_rows,
      (SELECT count(*) FROM kitty_records) AS kitty_rows,
      (SELECT count(*) FROM customer_records) AS customer_rows
  `);
  return result.rows[0];
}

export async function runAnalyticsTemplate(input: {
  user: AuthUser;
  templateName: string;
  parameters: Record<string, unknown>;
}) {
  const template = templates[input.templateName];
  if (!template) {
    return {
      summary: 'Unsupported analytics query. Use one of the allowlisted templates.',
      available_templates: Object.keys(templates)
    };
  }

  const fromDate = String(input.parameters.fromDate ?? '1970-01-01');
  const toDate = String(input.parameters.toDate ?? new Date().toISOString().slice(0, 10));
  const started = Date.now();
  const placeholderIndices = [...template.sql.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]));
  const paramCount = placeholderIndices.length ? Math.max(...placeholderIndices) : 0;
  const result = await query(template.sql, [fromDate, toDate].slice(0, paramCount));
  const durationMs = Date.now() - started;

  await query(
    `INSERT INTO analytics_queries(user_id, template_name, parameters, row_count, duration_ms)
     VALUES ($1, $2, $3, $4, $5)`,
    [input.user.id, input.templateName, JSON.stringify({ fromDate, toDate }), result.rowCount ?? 0, durationMs]
  );
  await auditLog({
    actorUserId: input.user.id,
    action: 'analytics.query',
    resourceType: 'analytics_template',
    resourceId: input.templateName,
    metadata: { fromDate, toDate, rowCount: result.rowCount ?? 0 }
  });

  return {
    summary: template.description,
    numbers_used: result.rows,
    assumptions: ['Only records in the selected date range are included.', 'This query uses an allowlisted read-only template.'],
    source: template.source,
    date_range: { fromDate, toDate },
    confidence: (result.rowCount ?? 0) > 0 ? 'medium' : 'low',
    recommended_next_action: (result.rowCount ?? 0) > 0 ? 'Compare this with CRM conversion after CRM integration.' : 'Add more lead data.'
  };
}
