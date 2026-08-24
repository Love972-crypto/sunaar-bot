import { z } from 'zod';

export const siteMediaReferenceSchema = z
  .object({
    assetId: z.string().min(1).nullable().optional(),
    src: z.string().min(1).nullable().optional(),
    alt: z.string().max(300).default(''),
    width: z.number().int().positive().nullable().optional(),
    height: z.number().int().positive().nullable().optional(),
    focalX: z.number().min(0).max(1).default(0.5),
    focalY: z.number().min(0).max(1).default(0.5),
    focalMobileX: z.number().min(0).max(1).optional(),
    focalMobileY: z.number().min(0).max(1).optional()
  })
  .refine((value) => Boolean(value.assetId || value.src), 'A media asset or fallback source is required.');

export const sitePageContentSchema = z
  .object({
    title: z.string().min(1).max(160),
    isVisible: z.boolean().default(true),
    seo: z
      .object({
        title: z.string().min(1).max(160),
        description: z.string().min(1).max(500),
        shareImage: siteMediaReferenceSchema.nullable().optional(),
        noIndex: z.boolean().optional(),
        author: z.string().trim().min(1).max(160).optional(),
        reviewedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()
      })
      .strict(),
    sections: z.record(z.unknown())
  })
  .strict();

export const siteCollectionContentSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().min(1).max(120),
    displayOrder: z.number().int().min(0).max(10_000).optional(),
    isVisible: z.boolean().optional(),
    eyebrow: z.string().min(1).max(120),
    shortDescription: z.string().min(1).max(500),
    story: z.string().min(1).max(3000),
    enquiryText: z.string().min(1).max(500),
    heroMode: z.enum(['wide', 'portrait']).default('wide'),
    hero: siteMediaReferenceSchema,
    heroMobile: siteMediaReferenceSchema.nullable().optional(),
    gallery: z.array(
      z
        .object({
          id: z.string().min(1).max(120),
          name: z.string().min(1).max(160),
          category: z.string().min(1).max(160),
          description: z.string().max(1000).optional(),
          enquiryText: z.string().min(1).max(500),
          isVisible: z.boolean().optional(),
          media: siteMediaReferenceSchema,
          mobileMedia: siteMediaReferenceSchema.nullable().optional()
        })
        .strict()
    ).max(300)
  })
  .strict();

export const siteBusinessFactValueSchema = z
  .object({
    text: z.string().max(3000).optional(),
    enabled: z.boolean().optional(),
    amount: z.number().finite().optional(),
    unit: z.string().max(80).optional(),
    url: z.string().max(1000).optional(),
    phone: z.string().max(40).optional(),
    details: z.record(z.unknown()).optional()
  })
  .passthrough();

export const siteStoreContentSchema = z
  .object({
    key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    name: z.string().min(1).max(160),
    displayOrder: z.number().int().min(0).max(10_000).optional(),
    isVisible: z.boolean().optional(),
    city: z.string().min(1).max(120),
    address: z.string().min(5).max(1000),
    phone: z.string().min(7).max(40),
    timing: z.string().min(3).max(160),
    email: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
      z.string().trim().email().max(254).nullable().optional()
    ),
    pincode: z.string().regex(/^\d{6}$/).nullable().optional(),
    directionsUrl: z.string().max(1500).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional()
  })
  .strict();

export type SiteMediaReference = z.infer<typeof siteMediaReferenceSchema>;
export type SitePageContent = z.infer<typeof sitePageContentSchema>;
export type SiteCollectionContent = z.infer<typeof siteCollectionContentSchema>;
export type SiteBusinessFactValue = z.infer<typeof siteBusinessFactValueSchema>;
export type SiteStoreContent = z.infer<typeof siteStoreContentSchema>;

export type PublicSiteMediaAsset = {
  id: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  altText: string;
  focalX: number;
  focalY: number;
  focalMobileX: number;
  focalMobileY: number;
  url: string;
  thumbnailUrl: string | null;
  posterUrl: string | null;
};

export type PublicSiteSnapshot = {
  schemaVersion: 1;
  version: number;
  publishedAt: string;
  pages: Record<string, SitePageContent>;
  collections: SiteCollectionContent[];
  businessFacts: Record<string, SiteBusinessFactValue>;
  stores: SiteStoreContent[];
  media: Record<string, PublicSiteMediaAsset>;
};

export type SiteValidationIssue = {
  level: 'error' | 'warning';
  resourceType: 'page' | 'collection' | 'business_fact' | 'store' | 'media' | 'system';
  resourceKey: string;
  field: string;
  message: string;
};

export type SiteValidationReport = {
  valid: boolean;
  errors: number;
  warnings: number;
  issues: SiteValidationIssue[];
  checkedAt: string;
};
