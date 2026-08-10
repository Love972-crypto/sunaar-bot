import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../types.js';

const queryMock = vi.hoisted(() => vi.fn());
const auditLogMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock
}));

vi.mock('../services/auditService.js', () => ({
  auditLog: auditLogMock
}));

const user: AuthUser = {
  id: 'user-1',
  email: 'owner@example.com',
  fullName: 'Owner',
  role: 'owner',
  accessRank: 3
};

describe('analytics templates', () => {
  beforeEach(() => {
    queryMock.mockReset();
    auditLogMock.mockReset();
    queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
    auditLogMock.mockResolvedValue(undefined);
  });

  it.each([
    ['slow_moving_stock', 'last_movement_date, purchase_date'],
    ['kitty_conversion', 'start_date'],
    ['top_customers', 'last_purchase_date']
  ])('applies the selected date range to %s', async (templateName, dateColumnText) => {
    const { runAnalyticsTemplate } = await import('../services/analyticsService.js');

    await runAnalyticsTemplate({
      user,
      templateName,
      parameters: { fromDate: '2026-07-01', toDate: '2026-07-08' }
    });

    const [sql, params] = queryMock.mock.calls[0];
    expect(sql).toContain('date($1)');
    expect(sql).toContain('date($2)');
    expect(sql).toContain(dateColumnText);
    expect(params).toEqual(['2026-07-01', '2026-07-08']);
  });
});
