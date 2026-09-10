/**
 * Downloads a favicon for every entry in service-domains.mjs from Google's
 * favicon service and writes it to public/service-icons/<key>.<ext>, where
 * <key> is the service name normalised to lower-case alphanumerics (the same
 * key ServiceAvatar looks up).
 *
 *   npm run collect:service-icons
 *
 * Then eyeball public/service-icons/ and delete anything low-res or wrong —
 * a missing file just means ServiceAvatar falls back to a coloured initial.
 * Re-run gen:service-icons afterwards so COLLECTED_ICONS matches the folder.
 *
 * These are third-party favicons used nominatively to identify a rentable
 * service, the same use as the hand-drawn glyphs in ServiceAvatar.
 */
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { SERVICE_DOMAINS } from './service-domains.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'service-icons');
const MIN_SIZE = 32; // below this an upscaled favicon looks bad — skip it

const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const faviconUrl = (domain) =>
  `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${domain}&size=256`;

/**
 * Services where Google's favicon is missing, tiny, or wrong (Skype's is now
 * the Teams logo, etc.). Each is a list of URLs to try before the Google
 * favicon; the first that returns a usable image wins.
 */
const SOURCE_OVERRIDES = {
  'Lowes': ['https://unavatar.io/lowes.com?fallback=false'],
  'T-Mobile': ['https://www.t-mobile.com/apple-touch-icon.png'],
  'Yammer': ['https://www.yammer.com/apple-touch-icon.png'],
  'Bybit': ['https://unavatar.io/bybit.com?fallback=false'],
  'Amtrak': ['https://unavatar.io/amtrak.com?fallback=false'],
};

/** [ext, width, height] for an image buffer, or null if unrecognised. */
function imageInfo(buf) {
  if (buf.length > 50 && buf.toString('utf8', 0, 300).includes('<svg')) {
    return ['svg', 512, 512];
  }
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return ['png', buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    // JPEG: walk the marker segments to the first SOF.
    let o = 2;
    while (o + 9 < buf.length) {
      if (buf[o] !== 0xff) break;
      const marker = buf[o + 1];
      const len = buf.readUInt16BE(o + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return ['jpg', buf.readUInt16BE(o + 7), buf.readUInt16BE(o + 5)];
      }
      o += 2 + len;
    }
    return ['jpg', 0, 0];
  }
  if (buf.length > 16 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return ['webp', 0, 0]; // dimensions vary by sub-format; trust Google's size=256
  }
  return null;
}

mkdirSync(OUT_DIR, { recursive: true });
for (const f of readdirSync(OUT_DIR)) rmSync(join(OUT_DIR, f));

const saved = [];
const tooSmall = [];
const failed = [];
const seen = new Map();

for (const [name, domain] of Object.entries(SERVICE_DOMAINS)) {
  if (!domain) continue;
  const key = normalize(name);
  const urls = [...(SOURCE_OVERRIDES[name] ?? []), faviconUrl(domain)];
  try {
    let buf = null;
    let info = null;
    for (const url of urls) {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) continue;
      const b = Buffer.from(await res.arrayBuffer());
      const i = imageInfo(b);
      if (i) {
        buf = b;
        info = i;
        break;
      }
    }
    if (!buf || !info) {
      failed.push(`${name} (no usable image)`);
      continue;
    }
    const [ext, w, h] = info;
    // Google serves one identical globe image when it has no real favicon.
    const hash = createHash('sha1').update(buf).digest('hex');
    if (seen.has(hash)) {
      failed.push(`${name} (generic fallback, same as ${seen.get(hash)})`);
      continue;
    }
    seen.set(hash, name);
    if (w && w < MIN_SIZE) {
      tooSmall.push(`${name} (${w}x${h})`);
      continue;
    }
    writeFileSync(join(OUT_DIR, `${key}.${ext}`), buf);
    saved.push(`${name} -> ${key}.${ext} (${w || '?'}x${h || '?'})`);
  } catch (err) {
    failed.push(`${name} (${err.message})`);
  }
}

console.log(`\nSaved ${saved.length}:`);
for (const s of saved) console.log(`  ${s}`);
if (tooSmall.length) {
  console.log(`\nSkipped ${tooSmall.length} (smaller than ${MIN_SIZE}px — keep the coloured initial):`);
  for (const s of tooSmall) console.log(`  ${s}`);
}
if (failed.length) {
  console.log(`\nFailed ${failed.length}:`);
  for (const s of failed) console.log(`  ${s}`);
}
console.log(`\nNext: review ${OUT_DIR}, delete bad ones, then \`npm run gen:service-icons\`.`);
