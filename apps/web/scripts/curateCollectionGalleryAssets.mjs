import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../../..');
const sourceRoot = join(
  repoRoot,
  '_assets',
  'harvest',
  'files',
  'sunaarbystj.com',
  'wp-content',
  'uploads',
  '2025',
  '09'
);
const outputRoot = join(repoRoot, 'apps', 'web', 'public', 'site', 'images', 'collections');
const provenancePath = join(
  repoRoot,
  'apps',
  'web',
  'public',
  'site',
  'collection-gallery-provenance.json'
);

// Hand-curated from the official Sunaar collection pages. Promotional posters,
// text-heavy graphics, responsive duplicates, logos and weak crops are excluded.
const selections = {
  'turkish-treasure': [
    'Asaaset-2.png',
    'Asseaat-1.png',
    'Asset-4-7.png',
    'Asset-4-9.png',
    'Asset-5-11.png',
    'Asset-6-7.png',
    'Asset-9-2.png'
  ],
  'swarna-mohini': [
    'hevjuoyyf4orllkzc2xz.webp',
    'mfsq7wqjsbsapbfhspmy.webp',
    'mohini-m-7.webp',
    'qaknig3afhrbah9vdg0l.webp',
    'vx2lltdwdxovrqkcpvnm.webp',
    'x4llihdtc82vy8i3lgs3.webp'
  ],
  'luxe-gents': [
    'Asset-10-2.webp',
    'Asset-11-3.webp',
    'Asset-12-2.webp',
    'Asset-13-1.webp',
    'Asset-16.webp',
    'Asset-3-3.webp',
    'Asset-4-3.webp',
    'Asset-8-3.webp',
    'Asset-9-2.webp'
  ],
  mangalam: [
    'mangalam-img-m-06.webp',
    'Mangalam-img02.webp',
    'Mangalam-img03.webp',
    'Mangalam-img04.webp',
    'Mangalam-img05.webp',
    'Mangalam-img07.webp',
    'Mangalam-img08.webp',
    'Mangalam-img09.webp'
  ],
  'bridal-edit': [
    'Asset-10-3.png',
    'Asset-4-6.png',
    'Asset-5-9.png',
    'Asset-84.png',
    'bridal-edit-img003.webp',
    'bridal-edit-img004.png',
    'bridal-edit-img010.png'
  ],
  'diamond-love': [
    'Asset-1-3.png',
    'Asset-10-2.png',
    'Asset-11-4.png',
    'Asset-16.png',
    'Asset-17-e1758544007362.png',
    'Asset-18-e1758543964804.png',
    'Asset-3-4.png',
    'diamonds-love-img03.webp'
  ],
  'kundan-glory': [
    'Kundan-img-m10.webp',
    'Kundan-img-m12.webp',
    'Kundan-img03.webp',
    'Kundan-img05.webp',
    'Kundan-img06.webp',
    'Kundan-img10.webp',
    'Kundan-img11.webp',
    'Kundan-img12.webp'
  ],
  'daily-bling': [
    'Asset-1-1.webp',
    'Asset-10-1.webp',
    'Asset-11-1.webp',
    'Asset-12-1.webp',
    'Asset-4-1.webp',
    'Asset-6-1.webp',
    'Asset-6.webp',
    'Asset-7-1-1-e1758882328166.webp',
    'Asset-9-1.webp'
  ]
};

await mkdir(outputRoot, { recursive: true });

const provenance = {
  generatedAt: new Date().toISOString(),
  sourceSite: 'https://sunaarbystj.com/collections/',
  policy:
    'Official product and model photography only. Text-heavy promotions, logos, decorative strips, weak crops and responsive duplicates were excluded during visual review.',
  collections: {}
};

for (const [slug, filenames] of Object.entries(selections)) {
  const collectionDir = join(outputRoot, slug);
  await rm(collectionDir, { recursive: true, force: true });
  await mkdir(collectionDir, { recursive: true });
  provenance.collections[slug] = [];

  for (const [index, filename] of filenames.entries()) {
    const sourcePath = join(sourceRoot, filename);
    const outputName = `${String(index + 1).padStart(2, '0')}.webp`;
    const outputPath = join(collectionDir, outputName);
    const result = await sharp(sourcePath)
      .rotate()
      .webp({ quality: 84, effort: 5, smartSubsample: true })
      .toFile(outputPath);

    provenance.collections[slug].push({
      asset: `/site/images/collections/${slug}/${outputName}`,
      width: result.width,
      height: result.height,
      sourceUrl: `https://sunaarbystj.com/wp-content/uploads/2025/09/${filename}`,
      harvestedSource: `_assets/harvest/files/sunaarbystj.com/wp-content/uploads/2025/09/${filename}`
    });
  }
}

await writeFile(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');

const total = Object.values(selections).reduce((sum, files) => sum + files.length, 0);
console.log(`Curated ${total} official collection images into ${outputRoot}`);
