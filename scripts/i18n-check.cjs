
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const {createTranslator} = require('next-intl');

const locales = ['en', 'yo', 'ha', 'ig'];
const source = require('../messages/en.json');
const reviews = require('../docs/language-review.json');
const pending = [];
const reviewRows = [['language','namespace','key','english','translation','review','namespace_sha256']];
const exportIndex = process.argv.indexOf('--review-pack');
const flatten = catalog => Object.fromEntries(Object.entries(catalog).flatMap(([ns, entries]) =>
  Object.entries(entries).map(([name, text]) => [ns + '.' + name, text])));
const keys = flatten(source);
const variables = value => [...new Set([...value.matchAll(/\{(\w+)(?=[},])/g)].map(m => m[1]))].sort();
function fail(locale, key, reason) {
  console.error(locale, key, reason);
  process.exitCode = 1;
}
for (const locale of locales) {
  const messages = require('../messages/' + locale + '.json');
  const strings = flatten(messages);
  const translate = createTranslator({locale, messages, onError(error) {fail(locale, error.code, error.message);}});
  for (const [key, original] of Object.entries(keys)) {
    const text = strings[key];
    if (typeof text !== 'string' || !text.trim()) {
      fail(locale,key,'Missing or empty translation');
      continue;
    }
    if (locale !== 'en' && text === original) fail(locale,key,'Identical to English');
    if (variables(original).join() !== variables(text).join()) fail(locale,key,'Placeholder mismatch');
    translate(key, Object.fromEntries(variables(original).map(k => [k, 2])));
  }
  for (const key of Object.keys(strings)) if (!(key in keys)) fail(locale,key,'Extra translation');
  let reviewed = 0;
  for (const ns of Object.keys(source)) {
    const hash = createHash('sha256').update(JSON.stringify([ns, locale, source[ns], messages[ns]])).digest('hex');
    const review = reviews[locale]?.[ns];
    const approved = review?.reviewer?.trim() && review?.sha256 === hash;
    if (exportIndex !== -1) {
      for (const [name, english] of Object.entries(source[ns])) {
        reviewRows.push([locale, ns, name, english, messages[ns]?.[name] ?? '', approved ? 'reviewed' : 'pending', hash]);
      }
    }
    if (approved) reviewed++;
    else pending.push(locale + '.' + ns);
    if (process.argv.includes('--hashes')) console.log(locale, ns, hash);
  }
  console.log(locale, Object.keys(strings).length, 'entries,', reviewed + '/' + Object.keys(source).length, 'namespaces reviewed');

}
for (const path of fs.readdirSync('src',{recursive:true}).filter(f=>/\.tsx?$/.test(f))) {
  const content = fs.readFileSync('src/'+path, 'utf8');
  for (const match of content.matchAll(/\bcopyText\(\s*['"]([^'"]+)['"]/g)) {
    if (!keys[match[1]]) fail('en', match[1], 'Unregistered key in ' + path);
  }
}

// Navigation uses stable configuration values for routing. Check each display label separately.
const labels = new Set(['comparisonFields', 'propertyTools', 'workflow', 'discovery', 'listingActions', 'setupSteps','navigation','common','authentication','public','onboarding','dashboard','account','events','workspace','sections']
  .flatMap(ns => Object.values(source[ns])).filter(value => !value.includes('{')).map(value => value.toLowerCase()));
for (const path of ['src/lib/navigation.tsx','src/lib/workspace-navigation.ts','src/lib/dashboard-titles.ts']) {
  const content = fs.readFileSync(path,'utf8');
  for (const match of content.matchAll(/(?:\b(?:title|label|mobileLabel):\s*|\/,\s*|\[)['"]([A-Z][^'"\n]{1,60})['"]/g)) {
    if (!labels.has(match[1].toLowerCase())) fail('en', match[1], 'Missing navigation label in ' + path);
  }
}
if (exportIndex !== -1) {
  const destination = process.argv[exportIndex + 1];
  if (!destination || !destination.endsWith('.csv')) throw new Error('Pass a .csv destination after --review-pack');
  // A leading apostrophe prevents spreadsheet programs from evaluating catalog text as a formula.
  const quote = text => '"' + text.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"','""') + '"';
  fs.writeFileSync(destination, '\uFEFF' + reviewRows.map(row=>row.map(quote).join(',')).join('\r\n') + '\r\n', 'utf8');
  console.log('Exported',reviewRows.length - 1,'entries for review.');
}
if (pending.length) {
  console.warn('Review pending for', pending.length, 'language/namespace pairs. See docs/LANGUAGE_COVERAGE.md.');
  if (process.argv.includes('--require-review')) process.exitCode = 1;
}
console.log('Checked catalog structure, interpolation and navigation labels. Run npm run i18n:audit for source coverage.');
