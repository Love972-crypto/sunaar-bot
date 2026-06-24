import type { AccessLevel, AuthUser } from '../types.js';

const accessRankByLevel: Record<AccessLevel, number> = {
  public: 0,
  staff: 1,
  manager: 2,
  owner: 3,
  admin_only: 4
};

export function allowedAccessLevelsForUser(user?: AuthUser, mode: 'public' | 'internal' = 'internal') {
  if (mode === 'public' || !user) return ['public'] as AccessLevel[];
  return (Object.entries(accessRankByLevel)
    .filter(([, rank]) => rank <= user.accessRank)
    .map(([level]) => level)) as AccessLevel[];
}

export function canManageDocuments(user: AuthUser) {
  return user.role === 'super_admin' || user.role === 'owner' || user.role === 'manager';
}

export function canViewAdmin(user: AuthUser) {
  return user.accessRank >= 2;
}
