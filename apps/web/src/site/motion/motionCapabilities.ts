export type MotionTier = 'cinematic' | 'balanced' | 'lite' | 'reduced';

export interface MotionCapabilitySnapshot {
  prefersReducedMotion: boolean;
  prefersReducedTransparency: boolean;
  saveData: boolean;
  effectiveType?: string;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  coarsePointer: boolean;
}

const SLOW_CONNECTIONS = new Set(['slow-2g', '2g']);

export function resolveMotionTier(snapshot: MotionCapabilitySnapshot): MotionTier {
  if (snapshot.prefersReducedMotion) return 'reduced';
  if (snapshot.saveData || SLOW_CONNECTIONS.has(snapshot.effectiveType ?? '')) return 'lite';

  const cores = snapshot.hardwareConcurrency ?? 4;
  const memory = snapshot.deviceMemory;
  const backingPixels = snapshot.viewportWidth
    * snapshot.viewportHeight
    * Math.min(snapshot.devicePixelRatio, 3) ** 2;
  const constrainedMemory = memory !== undefined && memory <= 2;
  const constrainedCpu = cores <= 2;
  const expensiveMobileSurface = snapshot.coarsePointer && backingPixels > 7_500_000 && cores < 8;

  if (
    snapshot.prefersReducedTransparency
    || constrainedMemory
    || constrainedCpu
    || expensiveMobileSurface
  ) {
    return 'lite';
  }

  const capableMemory = memory === undefined || memory >= 6;
  const capableCpu = cores >= 8;
  const capableViewport = snapshot.coarsePointer || snapshot.viewportWidth >= 1100;

  if (capableMemory && capableCpu && capableViewport) return 'cinematic';
  return 'balanced';
}

export function allowsScrollScrub(tier: MotionTier) {
  return tier === 'cinematic';
}

export function allowsPointerEffects(tier: MotionTier, coarsePointer: boolean) {
  return !coarsePointer && (tier === 'cinematic' || tier === 'balanced');
}
