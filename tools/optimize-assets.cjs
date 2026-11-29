/* Optimize the invitation's live images without changing registered coordinates. */
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'asset-optimization.json');
const backupDirectory = path.join(root, '.asset-backups');
sharp.concurrency(2);
sharp.cache({memory: 64, files: 12, items: 32});
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const matches = (file, patterns) => patterns.some(pattern => file.includes(pattern));

function local(file) {
  const resolved = path.resolve(root, file);
  if (!resolved.startsWith(root + path.sep)) throw new Error('Asset must stay inside the project: ' + file);
  return resolved;
}

async function readJSON(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

async function imageFiles(config) {
  const files = new Set(config.files);
  for (const directory of config.directories) {
    for (const entry of await fs.readdir(local(directory), {withFileTypes: true})) {
      if (entry.isFile() && /\.(webp|png|jpe?g)$/i.test(entry.name)) files.add(directory + '/' + entry.name);
    }
  }
  return [...files].filter(file => !config.exclude.includes(file)).sort();
}

function geometry(metadata) {
  return {width: metadata.width, height: metadata.height,
    pages: metadata.pages || 1, pageHeight: metadata.pageHeight || metadata.height,
    hasAlpha: metadata.hasAlpha, delay: metadata.delay || [], loop: metadata.loop ?? null};
}

function sameGeometry(before, after) {
  return ['width', 'height', 'pages', 'pageHeight', 'loop'].every(key => before[key] === after[key]) &&
    JSON.stringify(before.delay) === JSON.stringify(after.delay);
}

async function alpha(bytes) {
  return sharp(bytes, {animated: true}).ensureAlpha().extractChannel('alpha').raw().toBuffer();
}

async function preview(bytes, width) {
  return sharp(bytes, {animated: true}).flatten({background: '#f7e8d3'}).removeAlpha()
    .resize({width, withoutEnlargement: true}).raw().toBuffer({resolveWithObject: true});
}

// Tile SSIM measures local contrast/structure; MAE also limits colour drift.
function compare(before, after) {
  const {data: a, info: {width, height, channels}} = before, b = after.data;
  if (a.length !== b.length || channels !== 3) throw new Error('Preview geometry changed');
  let absolute = 0;
  for (let i = 0; i < a.length; i++) absolute += Math.abs(a[i] - b[i]);
  let score = 0, tiles = 0;
  const c1 = (255 * .01) ** 2, c2 = (255 * .03) ** 2;
  for (let top = 0; top < height; top += 8) for (let left = 0; left < width; left += 8) {
    let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, count = 0;
    for (let y = top; y < Math.min(top + 8, height); y++) {
      for (let x = left; x < Math.min(left + 8, width); x++) {
        const i = (y * width + x) * 3;
        const va = .2126*a[i] + .7152*a[i+1] + .0722*a[i+2];
        const vb = .2126*b[i] + .7152*b[i+1] + .0722*b[i+2];
        sa += va; sb += vb; saa += va*va; sbb += vb*vb; sab += va*vb; count++;
      }
    }
    const ma = sa/count, mb = sb/count;
    const va = Math.max(0, saa/count - ma*ma), vb = Math.max(0, sbb/count - mb*mb);
    score += (2*ma*mb + c1) * (2*(sab/count - ma*mb) + c2) /
      ((ma*ma + mb*mb + c1) * (va + vb + c2));
    tiles++;
  }
  return {ssim: score/tiles, meanAbsoluteError: absolute/a.length};
}

function profile(file, metadata, config) {
  if (matches(file, config.losslessPatterns) || metadata.format === 'png') {
    return {name: 'lossless detail', lossless: true, levels: [100], ssim: 1, error: 0};
  }
  if (matches(file, config.protectedPatterns)) {
    return {name: 'faces / opening composite', levels: [86, 90], ssim: .995, error: 1.6};
  }
  if (metadata.hasAlpha || (metadata.pages || 1) > 1) {
    return {name: 'transparent / animated', levels: [82, 86, 90], ssim: .993, error: 2};
  }
  return {name: 'photograph', levels: [78, 82, 86, 90], ssim: .991, error: 2.5};
}

async function optimizeOne(file, config, previous, dryRun) {
  const target = local(file), current = await fs.readFile(target), currentHash = digest(current);
  let source = current;
  if (previous && [previous.outputHash, previous.sourceHash].includes(currentHash)) {
    try { source = await fs.readFile(local(previous.backup)); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // A fresh checkout contains optimized files but no local backups. Never
      // recompress that generation just because the original is unavailable.
      if (currentHash === previous.outputHash) return {...previous, reused: true};
    }
  }
  const sourceHash = digest(source), metadata = await sharp(source, {animated: true}).metadata();
  const originalGeometry = geometry(metadata), rule = profile(file, metadata, config);
  const backup = '.asset-backups/' + sourceHash + path.extname(file);
  if (!dryRun) {
    await fs.mkdir(backupDirectory, {recursive: true});
    try { await fs.writeFile(local(backup), source, {flag: 'wx'}); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  let chosen = source, quality = null, metrics = {ssim: 1, meanAbsoluteError: 0}, alphaPreserved = true;
  let originalPreview, originalAlpha;
  for (const level of rule.levels) {
    const encoder = sharp(source, {animated: true});
    const candidate = metadata.format === 'png'
      ? await encoder.png({compressionLevel: 9, effort: 10, palette: false}).toBuffer()
      : await encoder.webp({quality: level, alphaQuality: 100, lossless: Boolean(rule.lossless),
          effort: 6, smartSubsample: true, smartDeblock: true,
          ...((metadata.pages || 1) > 1 ? {loop: metadata.loop, delay: metadata.delay, minSize: true} : {})}).toBuffer();
    if (candidate.length >= source.length * .97 || source.length-candidate.length < 256) continue;
    const next = geometry(await sharp(candidate, {animated: true}).metadata());
    if (!sameGeometry(originalGeometry, next)) throw new Error('Frame geometry/timing changed: ' + file);
    if (metadata.hasAlpha) {
      originalAlpha ??= await alpha(source);
      if (!originalAlpha.equals(await alpha(candidate))) continue;
    }
    if (rule.lossless) {
      const raw = data => sharp(data, {animated: true}).ensureAlpha().raw().toBuffer();
      if (!(await raw(source)).equals(await raw(candidate))) continue;
    } else {
      const width = Math.min(metadata.width, rule.name.startsWith('faces') ? 1024 : 640);
      originalPreview ??= await preview(source, width);
      const result = compare(originalPreview, await preview(candidate, width));
      if (result.ssim < rule.ssim || result.meanAbsoluteError > rule.error) continue;
      metrics = result;
    }
    chosen = candidate; quality = rule.lossless ? 'lossless' : level;
    break;
  }
  const outputHash = digest(chosen);
  if (!dryRun && currentHash !== outputHash) {
    const temporary = target + '.asset-tmp';
    await fs.writeFile(temporary, chosen);
    await fs.rename(temporary, target);
  }
  return {file, profile: rule.name, ...originalGeometry, sourceBytes: source.length,
    outputBytes: chosen.length, savedBytes: source.length-chosen.length, quality,
    alphaPreserved, ...metrics, sourceHash, outputHash, backup};
}

async function audit(files) {
  const assets = [];
  for (const file of files) {
    const stat = await fs.stat(local(file)), metadata = await sharp(local(file), {animated: true}).metadata();
    assets.push({file, bytes: stat.size, format: metadata.format, ...geometry(metadata)});
  }
  const report = {sharp: sharp.versions.sharp, files: assets.length,
    totalBytes: assets.reduce((n, asset) => n+asset.bytes, 0), assets};
  await fs.writeFile(path.join(root, 'asset-audit.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({files: report.files, totalBytes: report.totalBytes,
    largest: [...assets].sort((a,b) => b.bytes-a.bytes).slice(0, 8)}, null, 2));
}

async function restore(manifest) {
  if (!manifest) throw new Error('No optimization manifest exists');
  for (const asset of manifest.assets) {
    const target = local(asset.file), hash = digest(await fs.readFile(target));
    if (hash === asset.sourceHash) continue;
    if (hash !== asset.outputHash) throw new Error('Asset was edited after optimization: ' + asset.file);
    const original = await fs.readFile(local(asset.backup));
    if (digest(original) !== asset.sourceHash) throw new Error('Backup integrity failure: ' + asset.file);
    await fs.writeFile(target, original);
  }
  console.log('Restored the original image bytes; optimization can be reapplied.');
}

async function main() {
  const command = process.argv[2] || 'audit';
  const config = await readJSON(path.join(__dirname, 'assets.config.json'));
  const previous = await readJSON(manifestPath, null), allFiles = await imageFiles(config);
  const only = process.argv.find(argument => argument.startsWith('--only='))?.slice(7).split(',');
  const files = only ? allFiles.filter(file => only.includes(file)) : allFiles;
  if (!files.length) throw new Error('No configured assets selected');
  if (command === 'audit') return audit(files);
  if (command === 'restore') return restore(previous);
  if (command !== 'optimize') throw new Error('Use audit, optimize or restore');
  const old = new Map((previous?.assets || []).map(asset => [asset.file, asset]));
  const assets = [], dryRun = process.argv.includes('--dry-run');
  for (const file of files) {
    const result = await optimizeOne(file, config, old.get(file), dryRun);
    assets.push(result);
    // Save the journal incrementally so an interrupted build remains reversible.
    if (!dryRun) await fs.writeFile(manifestPath, JSON.stringify({sharp: sharp.versions.sharp,
      assets: [...new Map([...(previous?.assets || []), ...assets].map(a => [a.file, a])).values()]}, null, 2) + '\n');
    if (assets.length % 10 === 0) console.log('Processed ' + assets.length + '/' + files.length + ' images');
  }
  const resultAssets = [...new Map([...(previous?.assets || []), ...assets]
    .map(asset => [asset.file, asset])).values()].filter(asset => allFiles.includes(asset.file))
    .sort((a,b) => a.file.localeCompare(b.file));
  const sourceBytes = resultAssets.reduce((n, asset) => n+asset.sourceBytes, 0);
  const outputBytes = resultAssets.reduce((n, asset) => n+asset.outputBytes, 0);
  const totals = {files: resultAssets.length, optimizedFiles: resultAssets.filter(a => a.savedBytes > 0).length,
    sourceBytes, outputBytes, savedBytes: sourceBytes-outputBytes,
    savedPercent: +(100*(sourceBytes-outputBytes)/sourceBytes).toFixed(2)};
  if (!dryRun) await fs.writeFile(manifestPath, JSON.stringify({sharp: sharp.versions.sharp,
    totals, assets: resultAssets}, null, 2) + '\n');
  console.log(JSON.stringify({...totals, dryRun}, null, 2));
}

module.exports = {compare, preview, geometry};
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
