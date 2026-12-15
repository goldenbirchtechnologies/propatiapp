// Run against a local Next server using Playwright and Chrome. Uses an isolated visitor context.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const base = new URL(process.argv[2] || 'http://localhost:3000');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
  const browser = await chromium.launch({channel: 'chrome'});
  try {
    const context = await browser.newContext({viewport: {width: 1440, height: 980}});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(120000);
    await page.addInitScript(() => localStorage.setItem('cookieconsent', 'declined'));
    await page.goto(base.origin + '/?check=language', {waitUntil: 'domcontentloaded'});
    const selector = page.locator('header select:enabled').first();
    const location = page.locator('#home-location');
    const property = page.locator('#home-property-type');
    const expectedURL = page.url();
    await selector.waitFor();
    assert.equal(await selector.inputValue(), 'en');
    await location.fill('Property');
    await property.selectOption('apartment');

    async function switchTo(locale) {
      await selector.selectOption(locale);
      await page.waitForFunction(code => document.documentElement.lang === code, locale);
      assert.equal(await selector.inputValue(), locale);
    }

    for (const locale of ['yo','ha','ig','en','yo']) {
      await switchTo(locale);
      assert.equal(await location.inputValue(), 'Property');
      assert.equal(await property.inputValue(), 'apartment');
      assert.equal(page.url(), expectedURL);
      const catalog = require('../messages/' + locale + '.json');
      assert.ok((await page.locator('h1').first().innerText()).includes(catalog.public.findYourPlace));
      for (const width of [320,375,430,540,560,640,680,768,1024,1050,1152,1280,1393,1440]) {
        await page.setViewportSize({width, height: 850});
        const fits = await page.evaluate(() => {
          const select = document.querySelector('header select').getBoundingClientRect();
          return select.left >= 0 && select.right <= innerWidth + 1 &&
            [document.documentElement, document.querySelector('header'), document.querySelector('main')]
              .every(node => node.scrollWidth <= innerWidth + 1);
        });
        assert.ok(fits, locale + ' overflow at ' + width);
      }
      await page.setViewportSize({width: locale === 'yo' ? 1440 : 375, height: 850});
      console.log('Checked search, route and widths for', locale);
    }

    await page.reload({waitUntil: 'domcontentloaded'});
    assert.equal(await page.locator('html').getAttribute('lang'), 'yo');
    assert.equal(await selector.inputValue(), 'yo');
    const cookie = (await page.context().cookies()).find(c => c.name === 'propati_language');
    assert.ok(cookie?.httpOnly && cookie.sameSite === 'Lax' && cookie.value === 'yo');
    await page.setViewportSize({width: 375, height: 850});
    await page.goto(base.origin + '/sign-up?role=tenant', {waitUntil: 'domcontentloaded'});
    await selector.waitFor();
    await page.locator('#signup-terms').check();
    await switchTo('ha');
    assert.ok(await page.locator('#signup-terms').isChecked());
    assert.equal(await page.locator('#account-type-tenant').getAttribute('aria-checked'), 'true');
    // A second tab changing the cookie should update the first on focus.
    const other = await context.newPage();
    await other.goto(base.origin, {waitUntil: 'domcontentloaded'});
    const keyboard = other.locator('header select:enabled').first();
    assert.equal(await keyboard.inputValue(), 'ha');
    await keyboard.focus();
    await keyboard.press('End');
    await other.waitForFunction(() => document.documentElement.lang === 'ig');
    await page.bringToFront();
    await page.waitForFunction(() => document.documentElement.lang === 'ig');
    assert.ok(await page.locator('#signup-terms').isChecked());
    assert.equal(await page.locator('#account-type-tenant').getAttribute('aria-checked'), 'true');
    console.log('Checked keyboard selection and cross-tab synchronization');

    await other.close();
    await page.setViewportSize({width: 1366, height: 920});
    // Capture the Web Share payload locally. Never send financial details or open a share sheet.
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', {
      configurable: true, value: async payload => { window.lastEstimate = payload; }
    }));
    const mortgageURL = base.origin + '/mortgage-calculator?check=language';
    await page.goto(mortgageURL, {waitUntil: 'load'});
    await selector.waitFor();
    await page.locator('#years').fill('13');
    await page.locator('#years').blur();
    await page.locator('#rate').fill('12.5');
    await page.locator('#rate').blur();
    const monthly = page.locator('output[aria-labelledby="monthly-label"]');
    const amount = await monthly.textContent();
    assert.ok(amount.includes('₦'));
    for (const locale of ['en','yo','ha','ig','en']) {
      await switchTo(locale);
      const catalog = require('../messages/' + locale + '.json');
      assert.equal(page.url(), mortgageURL);
      assert.equal(await page.locator('#years').inputValue(), '13');
      assert.equal(await page.locator('#rate').inputValue(), '12.5');
      assert.equal(await monthly.textContent(), amount);
      assert.ok((await page.locator('label[for=rate]').textContent()).includes(catalog.propertyTools.annualInterestRate));
      await page.evaluate(() => { window.lastEstimate = null; });
      await page.getByRole('button', {name:catalog.discovery.shareEstimate,exact:true}).click();
      await page.waitForFunction(() => !!window.lastEstimate);
      const payload = await page.evaluate(() => window.lastEstimate);
      assert.ok(payload.text.includes(amount));
      assert.ok(payload.text.startsWith(catalog.comparisonFields.estimate.split('{')[0]), locale + ' estimate');
      const params = new URLSearchParams(new URL(payload.url).hash.slice(1));
      assert.equal(params.get('years'), '13');
      assert.equal(params.get('rate'), '12.5');
      for (const width of [320,375,768,1366]) {
        await page.setViewportSize({width, height: 850});
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), locale + ' calculator ' + width);
      }
    }
    console.log('Checked mortgage form, route, share preview, amount and widths in all four languages');
    assert.deepEqual(errors, []);
    console.log('Checked cookie, refresh and registration progress');
  } finally {
    await browser.close();
  }
}

run().catch(error => {console.error(error); process.exitCode = 1;});
