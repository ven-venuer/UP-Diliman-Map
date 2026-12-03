import fs from 'node:fs/promises';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, prune, quantize } from '@gltf-transform/functions';

const RAW_DIR = path.resolve('assets/raw');
const OUT_DIR = path.resolve('public/models');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  let rawFiles = [];
  try {
    const entries = await fs.readdir(RAW_DIR, { withFileTypes: true });
    rawFiles = entries
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.glb'))
      .map((e) => e.name)
      .sort();
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const manifest = [];

  for (const file of rawFiles) {
    const base = path.basename(file, path.extname(file));
    const inPath = path.join(RAW_DIR, file);
    const outPath = path.join(OUT_DIR, `${base}.glb`);

    const doc = await io.read(inPath);
    await doc.transform(dedup(), weld(), prune(), quantize());
    await io.write(outPath, doc);
    manifest.push(base);
    console.log(`Optimized ${file} -> public/models/${base}.glb`);
  }

  manifest.sort();
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${MANIFEST_PATH} (${manifest.length} model${manifest.length === 1 ? '' : 's'})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
