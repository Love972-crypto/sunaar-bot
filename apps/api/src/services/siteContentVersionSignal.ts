let publishedSiteRevision = 0;

export function getPublishedSiteRevision() {
  return publishedSiteRevision;
}

export function markPublishedSiteContentChanged() {
  publishedSiteRevision += 1;
  return publishedSiteRevision;
}
