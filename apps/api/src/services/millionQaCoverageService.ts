export function minimumMillionQaBatchRouteCount(batchSize: number) {
  assertPositiveInteger(batchSize, 'batchSize');
  return Math.max(1, Math.floor(batchSize / 2_000));
}

export function minimumMillionQaAggregateRouteCount(total: number) {
  assertPositiveInteger(total, 'total');
  return Math.max(1, Math.floor(total / 10_000));
}

function assertPositiveInteger(value: number, label: string) {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }
}
