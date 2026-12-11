'use strict';

// Websites (added through the app's own dialog, renamed in their settings, their tracking code, deleted with the typed
// confirmation; what a scenario adds is removed at its end), page views sent the way the app's tracker sends them (to
// the app's own address only), and the stats the app shows for a website.

const { When, Then } = require('@cucumber/cucumber');
const shared = require('./web-analytics-shared').sharedKeywords('umami', require('@cucumber/cucumber'));
const h = require('./umami-support');

/** The website list, opened and waited for until its table shows. */
async function websiteList(world) {
  const page = world.page;
  await h.go(page, `${h.base(world)}/websites`);
  await page.getByRole('button', { name: /Add website/i }).first().waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {});
  await page.getByRole('row').first().waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {});
  return page;
}

/** A website's row in the list, by its exact name. */
function websiteRow(page, name) {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) });
}

/** A field of a website's settings (name or domain): its data-test on 3.5, else its input by name. */
function field(page, what) {
  return page.locator(`[data-test="input-${what}"] input`).or(page.locator(`form input[name="${what}"]`)).first();
}

/** A website's settings page, opened from its row's edit button, and waited for. */
async function openSettings(world, name) {
  const site = await h.oneWebsite(world, name);
  const page = await websiteList(world);
  const row = websiteRow(page, site.name).first();
  await row.waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
    throw h.failure(page, `The website list does not show "${name}".`, { hint: 'Check that the signed-in user may see the website.' });
  });
  // The row's edit button: its data-test on 3.5, else (3.4) its link to the website's settings.
  await row.locator('[data-test="link-button-edit"]').or(row.locator(`a[href$="/websites/${site.id}/settings"]`)).first().click();
  await page.waitForURL((u) => u.pathname === `/websites/${site.id}/settings`, { timeout: h.WAIT.element });
  await field(page, 'name').waitFor({ state: 'visible', timeout: h.WAIT.element });
  await h.until(async () => (await field(page, 'name').inputValue()) === site.name);
  return { page, site };
}

/** A website's overview (its stats), opened and waited for until its metric cards show. */
async function overview(world, name, query = '', keepFilter = false) {
  const site = await h.oneWebsite(world, name);
  const page = world.page;
  const here = new URL(page.url());
  if (here.pathname !== `/websites/${site.id}` || (query && here.search !== query) || (!keepFilter && !query && here.search)) {
    await h.go(page, `${h.base(world)}/websites/${site.id}${query}`);
  }
  await page.getByText(/^Views$/).first().waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
    throw h.failure(page, `The web analytics did not show the stats of "${name}".`, { hint: 'Check that the signed-in user may see the website.' });
  });
  return { page, site };
}

/** The Pages table's link of a path: its address filters the overview by that path (whatever other filter it carries). */
function pathLink(page, site, path) {
  return page.locator(`a[href^="/websites/${site.id}?"]`).filter({ hasText: new RegExp(`^\\s*${h.escape(path)}\\s*$`) })
    .and(page.locator(`a[href*="path=eq.${encodeURIComponent(path)}"]`)).first();
}

/** A metric of the overview's cards ("Visitors", "Visits", "Views"), as a number; null while it loads. */
async function metric(page, label) {
  const t = (await page.locator('body').innerText().catch(() => '')).split('\n').map((x) => x.trim()).filter(Boolean);
  const start = t.findIndex((x) => /^(Last |Today|This |All time)/i.test(x));
  for (let i = Math.max(0, start); i < t.length - 1; i += 1) {
    if (t[i] === label && /^[\d,.]+[kKmM]?$/.test(t[i + 1])) {
      const v = t[i + 1].replace(/,/g, '');
      const n = parseFloat(v) * (/k$/i.test(v) ? 1000 : /m$/i.test(v) ? 1e6 : 1);
      return Math.round(n);
    }
  }
  return null;
}

/**
 * A value of the page once it has settled: the overview's numbers count up from 0 to their value (an animation), so a
 * value is taken only when it has stayed the same for a second; null when it never shows within the budget.
 */
async function settled(read, budget = h.WAIT.element) {
  const end = Date.now() + budget;
  let last;
  let since = Date.now();
  while (Date.now() < end) {
    const now = await read().catch(() => null);
    if (now !== last) { last = now; since = Date.now(); } else if (now !== null && Date.now() - since >= 1000) return now;
    await new Promise((r) => setTimeout(r, 200));
  }
  return last === undefined ? null : last;
}

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { When } = shared;
/**
 * Add a website through the app's own "Add website" dialog (its name and its domain); the step waits until the list
 * shows it. The scenario removes it at its end (by its exact name).
 *
 * Example #1: When I add the website "Garden Club" for the domain "garden.example"
 * Example #2: And I add the website "Plot Exchange" for the domain "plots.example"
 * Example #3: When we add the website "Seed Swap" for the domain "seeds.example"
 * Example #4: And I add the website "Harvest Fair" for the domain "harvest.example"
 * Example #5: * I add the website "Tool Library" for the domain "tools.example"
 *
 */
When(/^(?:I|we) add the website "([^"]+)" for the domain "([^"]+)"$/, async function (name, domain) {
  if ((await h.websitesNamed(this, name)).length) {
    throw h.failure(this.page, `The web analytics has a website "${name}" already: a scenario adds its own, never takes one over.`, { hint: 'Name another website, or remove that one.' });
  }
  const page = await websiteList(this);
  await page.getByRole('button', { name: /Add website/i }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Domain').fill(domain);
  this.waWebsites.push(name);
  await dialog.locator('[data-test="button-submit"]').click();
  const shown = await h.until(async () => (await websiteRow(page, name).count()) > 0);
  if (!shown) throw h.failure(page, `The web analytics did not add the website "${name}": ${(await h.text(dialog)).slice(0, 160) || 'its list does not show it'}.`, { hint: 'Check the dialog\'s message (a domain the app does not take).' });
});
}

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { Then } = shared;
/**
 * The website list shows (or does not show) the website of this exact name.
 *
 * Example #1: Then the web analytics should list the website "Allotment Society"
 * Example #2: And the web analytics should not list the website "Garden Club"
 * Example #3: Then the web analytics should list the website "Garden Club"
 * Example #4: And the web analytics should not list the website "Seed Swap"
 * Example #5: * the web analytics should list the website "Plot Exchange"
 *
 * Fails with: The web analytics does not list the website "A site nobody added"
 * Hint: Check the website's name, and that the signed-in user may see it.
 */
Then(/^the web analytics should (not )?list the website "([^"]+)"$/, async function (not, name) {
  const page = await websiteList(this);
  const count = () => websiteRow(page, name).count();
  if (not) {
    await page.waitForTimeout(300);
    if ((await count()) > 0) throw h.failure(page, `The web analytics lists the website "${name}"`, { hint: 'Delete it first.' });
  } else if (!(await h.until(async () => (await count()) > 0))) {
    throw h.failure(page, `The web analytics does not list the website "${name}"`, { hint: 'Check the website\'s name, and that the signed-in user may see it.' });
  }
});
}

/**
 * The website list shows the website's icon beside its name: an image from the app's own address that the browser has
 * drawn (it loaded, and it has a size), not a broken one and not one from elsewhere.
 *
 * Example #1: Then the website "Allotment Society" should show its icon
 * Example #2: And the website "Garden Club" should show its icon
 * Example #3: Then the website "Seed Swap" should show its icon
 * Example #4: And the website "Plot Exchange" should show its icon
 * Example #5: * the website "Harvest Fair" should show its icon
 *
 * Fails with: The icon of "Allotment Society" is a broken image
 * Hint: Point the app's FAVICON_URL at an icon the browser draws: its /favicon-32x32.png.
 */
Then(/^the website "([^"]+)" should show its icon$/, async function (name) {
  const page = await websiteList(this);
  const img = websiteRow(page, name).first().locator('img').first();
  if (!(await h.until(async () => (await img.count()) > 0))) throw h.failure(page, `The website list shows no icon beside "${name}".`, { hint: 'Check the website\'s name.' });
  const own = new URL(h.base(this)).origin;
  const state = async () => img.evaluate((el) => ({ src: el.currentSrc || el.src, complete: el.complete, width: el.naturalWidth }));
  const drawn = await h.until(async () => { const s = await state(); return s.complete && s.width > 0; });
  const s = await state();
  if (new URL(s.src, own).origin !== own) throw h.failure(page, `The icon of "${name}" comes from ${new URL(s.src, own).origin}, not from the web analytics itself.`, { hint: 'Set the app\'s FAVICON_URL to an icon of its own (its /favicon-32x32.png).' });
  if (!drawn) throw h.failure(page, `The icon of "${name}" is a broken image (${new URL(s.src, own).pathname} drew nothing).`, { hint: 'Point the app\'s FAVICON_URL at an icon the browser draws: its /favicon-32x32.png.' });
});

/**
 * Change a website's name or its domain in its settings (typed, then "Save"); the step waits until the app says it
 * saved. A website renamed keeps being removed at the scenario's end when the scenario added it.
 *
 * Example #1: When I change the name of the website "Garden Club" to "Garden Club News"
 * Example #2: And I change the domain of the website "Garden Club" to "news.garden.example"
 * Example #3: When we change the name of the website "Seed Swap" to "Seed Swap 2026"
 * Example #4: And I change the domain of the website "Plot Exchange" to "exchange.example"
 * Example #5: * I change the name of the website "Harvest Fair" to "Autumn Fair"
 *
 */
When(/^(?:I|we) change the (name|domain) of the website "([^"]+)" to "([^"]+)"$/, async function (what, name, value) {
  const { page } = await openSettings(this, name);
  await field(page, what).fill(value);
  await page.locator('[data-test="button-submit"]').or(page.locator('form button[type="submit"]')).first().click();
  const saved = await h.until(() => page.getByText(/^Saved/).first().isVisible());
  if (!saved) throw h.failure(page, `The web analytics did not save the ${what} of "${name}".`, { hint: 'Check the field\'s message.' });
  if (what === 'name' && this.waWebsites.includes(name)) this.waWebsites.push(value);
});

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { Then } = shared;
/**
 * A website's tracking code (its settings) loads the app's tracker script from the app's own address and names the
 * website's id.
 *
 * Example #1: Then the tracking code of the website "Allotment Society" should load the tracker
 * Example #2: And the tracking code of the website "Garden Club" should load the tracker
 * Example #3: Then the tracking code of the website "Seed Swap" should load the tracker
 * Example #4: And the tracking code of the website "Plot Exchange" should load the tracker
 * Example #5: * the tracking code of the website "Harvest Fair" should load the tracker
 *
 */
Then(/^the tracking code of the website "([^"]+)" should load the tracker$/, async function (name) {
  const { page, site } = await openSettings(this, name);
  const code = await page.locator('textarea').first().inputValue().catch(() => '');
  const src = (code.match(/src="([^"]+)"/) || [])[1] || '';
  const ok = /\/script\.js$/.test(src) && new URL(src, h.base(this)).origin === new URL(h.base(this)).origin && code.includes(`data-website-id="${site.id}"`);
  if (!ok) throw h.failure(page, `The tracking code of "${name}" does not load the tracker from the app with the website's id: ${code.slice(0, 160)}`, { hint: 'The app writes its address into the code: check its address (and APP_URL behind a proxy).' });
});
}

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { When } = shared;
/**
 * Delete a website from its settings: "Delete", the word DELETE typed as the app asks, and confirmed; the step waits
 * until the website list answers without it. Only the website of this exact name, and only when one has it.
 *
 * Example #1: When I delete the website "Garden Club"
 * Example #2: And I delete the website "Seed Swap"
 * Example #3: When we delete the website "Plot Exchange"
 * Example #4: And I delete the website "Harvest Fair"
 * Example #5: * I delete the website "Tool Library"
 *
 */
When(/^(?:I|we) delete the website "([^"]+)"$/, async function (name) {
  const { page } = await openSettings(this, name);
  await page.locator('[data-test="button-delete"]').or(page.getByRole('button', { name: 'Delete', exact: true })).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name="confirm"]').fill('DELETE');
  await dialog.getByRole('button', { name: /^Delete$/i }).click();
  await page.waitForURL((u) => /^\/websites\/?$/.test(u.pathname), { timeout: h.WAIT.element }).catch(() => {});
  const gone = await h.until(async () => (await h.websitesNamed(this, name)).length === 0, h.WAIT.request);
  if (!gone) throw h.failure(page, `The web analytics still has the website "${name}".`, { hint: 'Check that the signed-in user may delete it.' });
  this.waWebsites = this.waWebsites.filter((n) => n.toLowerCase() !== name.toLowerCase());
});
}

// Made-up visitors for the tracker step: each a browser of its own (its user agent), so the app counts them apart.
const VISITORS = ['en-GB 1920x1080', 'en-US 1366x768', 'de-DE 390x844', 'fr-FR 1440x900', 'es-ES 1280x800'];
function visitorAgent(n) {
  return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.${n}.0 Safari/537.36`;
}

/**
 * Send page views of a website the way its tracker does (the app's /api/send, one made-up visitor each, a browser's
 * user agent): only to the app's own address, so a project can never point it at a real site. The step waits until
 * the app has taken each one.
 *
 * Example #1: When I send page views of "/plots" and "/contact" to the website "Allotment Society"
 * Example #2: And I send page views of "/events" to the website "Garden Club"
 * Example #3: When we send page views of "/", "/plots" and "/events" to the website "Allotment Society"
 * Example #4: And I send page views of "/seeds" to the website "Seed Swap"
 * Example #5: * I send page views of "/about" and "/join" to the website "Plot Exchange"
 *
 */
When(/^(?:I|we) send page views of ((?:"[^"]+"(?:, | and )?)+) to the website "([^"]+)"$/, async function (paths, name) {
  const site = await h.oneWebsite(this, name);
  const target = new URL('/api/send', h.base(this));
  if (target.origin !== new URL(h.base(this)).origin) throw h.friendly({ message: 'The tracker step sends only to the web analytics\' own address.', hint: 'Check the launch URL.' });
  const ctx = await h.visitorRequests(this);
  this.waSent = this.waSent || 0;
  for (const path of h.names(paths)) {
    if (!path.startsWith('/')) throw h.friendly({ message: `"${path}" is not a path of the website: a page view names a path ("/plots"), never another address.`, hint: 'Name the page by its path.' });
    const n = this.waSent;
    const [language, screen] = VISITORS[n % VISITORS.length].split(' ');
    const res = await ctx.post(target.href, {
      headers: { 'User-Agent': visitorAgent(1000 + n + Math.floor(Math.random() * 100000)), 'Content-Type': 'application/json' },
      data: { type: 'event', payload: { website: site.id, hostname: site.domain, url: path, title: path, language, screen, referrer: '' } },
      failOnStatusCode: false, timeout: h.WAIT.request, maxRedirects: 0,
    });
    if (res.status() !== 200) throw h.failure(this.page, `The web analytics did not take the page view of "${path}" (it answered ${res.status()}).`, { hint: 'Check the website, and that the app is not told to ignore this visitor.' });
    this.waSent += 1;
  }
});

/**
 * The overview of a website counts this many views, visitors or visits (its cards, over the app's default range, the
 * last 24 hours); checked again within the wait budget while the stats load.
 *
 * Example #1: Then the website "Allotment Society" should count 9 views
 * Example #2: And the website "Allotment Society" should count 5 visitors
 * Example #3: Then the website "Garden Club" should count 2 views
 * Example #4: And the website "Garden Club" should count 2 visits
 * Example #5: * the website "Allotment Society" should count at least 9 views
 *
 * Fails with: The website "Allotment Society" counts 9 views, not 900
 * Hint: Check the page views sent (each a visitor of its own), and the overview's range (the last 24 hours).
 */
Then(/^the website "([^"]+)" should count (at least )?(\d+) (views|visitors|visits)$/, async function (name, atLeast, n, what) {
  const label = { views: 'Views', visitors: 'Visitors', visits: 'Visits' }[what];
  const wanted = Number(n);
  const { page } = await overview(this, name);
  let seen = null;
  // The app may still be writing a page view just sent: read again (after a reload) until it agrees, within the budget.
  const end = Date.now() + h.WAIT.request;
  for (;;) {
    seen = await settled(() => metric(page, label));
    if (seen !== null && (atLeast ? seen >= wanted : seen === wanted)) break;
    if (Date.now() > end) break;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText(/^Views$/).first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  }
  if (seen === null || (atLeast ? seen < wanted : seen !== wanted)) {
    throw h.failure(page, `The website "${name}" counts ${seen} ${what}, not ${atLeast ? 'at least ' : ''}${wanted}`, { hint: 'Check the page views sent (each a visitor of its own), and the overview\'s range (the last 24 hours).' });
  }
});

/**
 * The overview's Pages table lists this path with this many visitors.
 *
 * Example #1: Then the pages of the website "Allotment Society" should list "/plots" with 2 visitors
 * Example #2: And the pages of the website "Allotment Society" should list "/contact" with 1 visitor
 * Example #3: Then the pages of the website "Garden Club" should list "/events" with 1 visitor
 * Example #4: And the pages of the website "Allotment Society" should list "/" with 2 visitors
 * Example #5: * the pages of the website "Allotment Society" should list "/events/spring-meeting" with 1 visitor
 *
 * Fails with: The pages of "Allotment Society" do not list "/a-page-nobody-read" with 1 visitors
 * Hint: Check the path (as the Pages table shows it), and the page views sent.
 */
Then(/^the pages of the website "([^"]+)" should list "([^"]+)" with (\d+) visitors?$/, async function (name, path, n) {
  const { page, site } = await overview(this, name, '', true);
  const link = pathLink(page, site, path);
  const read = async () => {
    if (!(await link.count())) return null;
    // The link's row: the nearest of its parents that also holds the count beside it.
    const row = await link.evaluate((el) => { let n = el; for (let i = 0; i < 6 && n.parentElement; i += 1) { n = n.parentElement; if (/\n/.test(n.innerText.trim())) return n.innerText; } return ''; });
    const m = row.replace(/\s+/g, ' ').match(new RegExp(`${h.escape(path)}\\s+(\\d+)`));
    return m ? Number(m[1]) : null;
  };
  const ok = (await settled(read)) === Number(n) || (await h.until(async () => (await settled(read, 3000)) === Number(n), h.WAIT.element));
  if (!ok) throw h.failure(page, `The pages of "${name}" do not list "${path}" with ${n} visitors (${(await read()) ?? 'not listed'})`.replace(/ \(not listed\)$/, ''), { hint: 'Check the path (as the Pages table shows it), and the page views sent.' });
});

/**
 * The overview's referrers list this referring domain.
 *
 * Example #1: Then the referrers of the website "Allotment Society" should list "search.example"
 * Example #2: And the referrers of the website "Allotment Society" should list "news.example"
 * Example #3: Then the referrers of the website "Garden Club" should list "search.example"
 * Example #4: And the referrers of the website "Allotment Society" should list "search.example"
 * Example #5: * the referrers of the website "Allotment Society" should list "news.example"
 *
 * Fails with: The referrers of "Allotment Society" do not list "nowhere.example"
 * Hint: A referrer is the domain a visitor came from: check the page views sent.
 */
Then(/^the referrers of the website "([^"]+)" should list "([^"]+)"$/, async function (name, domain) {
  const { page, site } = await overview(this, name);
  const link = page.locator(`a[href="/websites/${site.id}?referrer=eq.${encodeURIComponent(domain)}"]`);
  if (!(await h.until(async () => (await link.count()) > 0))) throw h.failure(page, `The referrers of "${name}" do not list "${domain}"`, { hint: 'A referrer is the domain a visitor came from: check the page views sent.' });
});

/**
 * Filter a website's overview by a path (the Pages table's link); the step waits until the overview shows the filter.
 *
 * Example #1: When I filter the stats of the website "Allotment Society" by the path "/plots"
 * Example #2: And I filter the stats of the website "Allotment Society" by the path "/events"
 * Example #3: When we filter the stats of the website "Garden Club" by the path "/events"
 * Example #4: And I filter the stats of the website "Allotment Society" by the path "/"
 * Example #5: * I filter the stats of the website "Allotment Society" by the path "/contact"
 *
 */
When(/^(?:I|we) filter the stats of the website "([^"]+)" by the path "([^"]+)"$/, async function (name, path) {
  const { page, site } = await overview(this, name);
  const link = pathLink(page, site, path);
  if (!(await h.until(async () => (await link.count()) > 0))) throw h.failure(page, `The pages of "${name}" do not list "${path}" to filter by.`, { hint: 'Check the path, and the page views sent.' });
  await link.click();
  await h.until(() => new URL(page.url()).searchParams.get('path') === `eq.${path}`);
  await page.getByText(/^Views$/).first().waitFor({ state: 'visible', timeout: h.WAIT.element });
});
