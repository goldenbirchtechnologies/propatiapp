// Generate unreviewed machine-translation drafts for static source candidates.
// This never changes source code or production catalogs. It writes only to tmp/.
const fs = require('node:fs');
const path = require('node:path');

const inventoryPath = process.argv[2] || 'tmp/i18n-latest2.json';
const outputPath = process.argv[3] || 'tmp/i18n-all-drafts.json';
const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));
const candidates = [...new Set(inventory.rows.map((row) => row[3]).filter((value) =>
  typeof value === 'string' && /[A-Za-z]{2}/.test(value) && value.length >= 2))];
const existing = fs.existsSync(outputPath) ? JSON.parse(fs.readFileSync(outputPath, 'utf8')) : {};
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function translateBatch(language, items) {
  const query = new URLSearchParams({ client: 'gtx', sl: 'en', tl: language, dt: 't', q: items.join('\n') });
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(`https://translate.googleapis.com/translate_a/single?${query.toString()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      const text = (payload[0] || []).map((part) => part[0] || '').join('');
      const values = text.split('\n');
      if (values.length === items.length) return values;
      throw new Error(`alignment ${values.length}/${items.length}`);
    } catch (error) {
      if (attempt === 3) throw error;
      await delay(attempt * 1200);
    }
  }
  return [];
}

async function run(language) {
  const bucket = existing[language] ||= {};
  const pending = candidates.filter((value) => !Object.hasOwn(bucket, value));
  console.log(`${language}: ${pending.length} remaining of ${candidates.length}`);
  for (let index = 0; index < pending.length;) {
    const items = [];
    let chars = 0;
    while (index + items.length < pending.length && items.length < 50) {
      const item = pending[index + items.length];
      if (chars + item.length + 1 > 1800 && items.length) break;
      items.push(item);
      chars += item.length + 1;
    }
    try {
      const values = await translateBatch(language, items);
      items.forEach((source, offset) => {
        bucket[source] = values[offset]?.trim() || source;
      });
    } catch (error) {
      items.forEach((source) => { bucket[source] = source; });
      console.warn(`${language}: batch ${index}-${index + items.length - 1} failed: ${error.message}`);
    }
    index += items.length;
    if (Math.floor(index / 50) % 10 === 0) {
      fs.writeFileSync(outputPath, JSON.stringify(existing, null, 2), 'utf8');
      console.log(`${language}: ${Math.min(index, pending.length)}/${pending.length}`);
    }
    await delay(100);
  }
  fs.writeFileSync(outputPath, JSON.stringify(existing, null, 2), 'utf8');
}

(async () => {
  for (const language of ['yo', 'ha', 'ig']) await run(language);
  console.log(`Drafted ${candidates.length} distinct source strings to ${path.resolve(outputPath)}`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
