// Run alongside scripts/i18n-browser.cjs against a local visitor preview.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const base = new URL(process.argv[2] || 'http://localhost:3000');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
  const browser = await chromium.launch({channel: 'chrome'});
  const issues = [];
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem('cookieconsent', 'declined'));
    page.on('pageerror', error => issues.push(error.message));
    const routes = [
      ['about-us', 'buildingTrustIn', 'about'],
      ['careers', 'helpNigeria', null],
      ['how-it-works', 'fromSearch', 'how'],
      ['press', 'newsroom', 'press'],
      ['verification', 'fiveChecks', 'verify'],
    ];
    for (const locale of ['en','yo','ha','ig']) {
      const messages = require('../messages/' + locale + '.json');
      await context.addCookies([{url: base.origin, name: 'propati_language', value: locale, httpOnly: true}]);
      for (const [route, heading, description] of routes) {
        const path = '/' + route;
        await page.setViewportSize({width: 375, height: 820});
        const response = await page.goto(base.origin + path, {waitUntil: 'load', timeout: 180000});
        assert.ok(response.ok(), path + ' ' + response.status());
        assert.equal(new URL(page.url()).pathname, path);
        assert.equal(await page.locator('html').getAttribute('lang'), locale);
        const text = await page.locator('h1').first().textContent();
        assert.ok(text.includes(messages.discovery[heading]), locale + ' ' + path + ' ' + text);
        const content = { 'about-us': 'tenants', careers: 'careers', 'how-it-works': 'move', press: 'pressChecks', verification: 'intro' };
        assert.ok((await page.locator('body').innerText()).replace(/\s+/g, ' ').includes(messages.marketing[content[route]]), 'Page copy: ' + locale + path);
        if (description) {
          const meta = page.locator('meta[name="description"]').last();
          assert.equal(await meta.getAttribute('content'), messages.publicInfo[description]);
        }
        if (route === 'careers') {
          await page.locator('header select:enabled').first().waitFor({timeout: 120000});
          const filter = page.getByRole('button', {name: 'Abuja', exact: true});
          await filter.click();
          await page.waitForFunction(() => document.querySelectorAll('#open-roles article').length === 1);
          const role = page.locator('#open-roles article');
          assert.ok((await role.textContent()).includes(messages.discovery.operationsAssociateVerification));
          assert.ok(decodeURIComponent(await role.locator('a').getAttribute('href')).includes('Operations Associate'));
          await page.getByRole('button', {name: messages.discovery.allLocations, exact:true}).click();
          await page.waitForFunction(() => document.querySelectorAll('#open-roles article').length === 4);
        }
        for (const width of [320,375,768,1440]) {
          await page.setViewportSize({width, height:820});
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          if (overflow > 1) issues.push([locale,route,width,overflow].join(' '));
        }
      }
      console.log('Checked public titles, metadata, job filters, links and page widths in', locale);
    }
    assert.deepEqual(issues, []);
  } finally {
    await browser.close();
  }
}

run().catch(error => {console.error(error); process.exitCode = 1;});
