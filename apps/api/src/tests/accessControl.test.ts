import { describe, expect, it } from 'vitest';
import { allowedAccessLevelsForUser } from '../security/accessControl.js';

describe('access control', () => {
  it('public mode only allows public documents', () => {
    expect(allowedAccessLevelsForUser(undefined, 'public')).toEqual(['public']);
  });

  it('staff cannot access owner-only data', () => {
    expect(
      allowedAccessLevelsForUser({
        id: 'u1',
        email: 'staff@sunaar.local',
        fullName: 'Staff',
        role: 'sales_staff',
        accessRank: 1
      })
    ).toEqual(['public', 'staff']);
  });
});
