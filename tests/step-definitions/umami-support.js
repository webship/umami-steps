'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions (only hooks: one that notes every request a page sends, one that
// keeps secrets out of webship-js's list of the browser's errors and lets through the one error the app is known to
// log before a sign-in, and one that removes what a scenario made). It holds what the steps share, and what a project
// can require for steps of its own: the settings (worldParameters.webAnalytics), signing in and out, the admin's own
// request context (the app's REST API, with a token of its own), and the masking of every secret.
//
// A secret is never shown: not a password (the admin's read from a file only its owner can read; a scenario user's
// random, in memory for that scenario), and not a sign-in token (the app keeps it in the browser's localStorage, as
// "umami.auth", where a session cookie would be on other apps). What a scenario makes (websites, users) is removed at
// its end, each by its exact name, and only that: the admin is never touched.

const crypto = require('crypto');
const fs = require('fs');
const { Before, After, AfterStep } = require('@cucumber/cucumber');
// Playwright as webship-js has it (the pack adds no copy of its own).
const { request: playwrightRequest } = require(require.resolve('playwright', { paths: [require.resolve('webship-js/package.json')] }));
const webship = require('webship-js/tests/step-definitions/webship');

// The scenario that runs now: a failure's whole text (with the page's address webship-js adds, "Page: …") is masked.
let current = null;

/** webship-js's failure, its whole message masked. */
function failure(page, message, options) {
  const e = webship.failure(page, message, options);
  if (current && e && e.message) e.message = hide(current, e.message);
  return e;
}

/** webship-js's friendly error, its whole message masked. */
function friendly(options) {
  const e = webship.friendly(options);
  if (current && e && e.message) e.message = hide(current, e.message);
  return e;
}

// The budgets of the waits (milliseconds): each is a ceiling, not a pause.
const WAIT = { element: 15000, request: 20000, form: 20000 };

// The app keeps its sign-in token in the browser's localStorage under this key.
const TOKEN_KEY = 'umami.auth';

/**
 * The settings of the pack, `worldParameters.webAnalytics` in cucumber.js: `username` (the admin's, "admin" by default)
 * `passwordFile` (a file holding the admin's password; UMAMI_PASSWORD_FILE in the environment wins) and
 * `blockOutsideRequests` (false by default).
 */
function settings(world) {
  const own = (world.parameters && world.parameters.webAnalytics) || {};
  return {
    username: process.env.UMAMI_ADMIN || own.username || 'admin',
    passwordFile: process.env.UMAMI_PASSWORD_FILE || own.passwordFile || '',
    // Abort every request of the browser to another address than the app's (each is still noted for the step that
    // checks there were none): the pack's own suite sets it, so a run never reaches anywhere else.
    blockOutsideRequests: own.blockOutsideRequests === true,
  };
}

/** The app's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const url = (world.parameters && world.parameters.launchUrl) || world.launchUrl || '';
  if (!url) throw friendly({ message: 'No launch URL is set, so the web analytics has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment.' });
  return String(url).replace(/\/+$/, '');
}

/** The admin's password, read from its file (never from a feature or a command line). */
function adminPassword(world) {
  const file = settings(world).passwordFile;
  if (!file) throw friendly({ message: 'No password file is set for the web analytics\' admin.', hint: 'Set UMAMI_PASSWORD_FILE in the environment, or worldParameters.webAnalytics.passwordFile in cucumber.js: a file only you can read, holding the admin\'s password.' });
  let text;
  try { text = fs.readFileSync(file, 'utf8').trim(); } catch (e) {
    throw friendly({ message: `The web analytics' admin password could not be read from its file: ${e.code || e.message}.`, hint: 'Check UMAMI_PASSWORD_FILE (or worldParameters.webAnalytics.passwordFile).' });
  }
  if (!text) throw friendly({ message: 'The web analytics\' admin password file is empty.', hint: 'Write the admin\'s password into it.' });
  if (!world.waSecrets.includes(text)) world.waSecrets.push(text);
  return text;
}

/** A password made for a user of a scenario: random, in memory only. */
function newPassword(world) {
  const p = `Ws-${crypto.randomBytes(15).toString('base64url')}`;
  world.waSecrets.push(p);
  return p;
}

/** Every secret taken out of a text: passwords and sign-in tokens (the app's are JWTs). */
function hide(world, text) {
  let out = String(text === undefined || text === null ? '' : text);
  const secrets = [...(world.waSecrets || [])].filter((s) => s && s.length >= 6);
  for (const s of secrets) out = out.split(s).join('…');
  return out
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '…')
    .replace(/(Authorization["']?\s*[:=]\s*["']?Bearer\s+)[^\s"',]+/gi, '$1…')
    .replace(/(umami\.auth["']?\s*[:=,]\s*)["']?[^"'\s,}]+/gi, '$1…');
}

/** Escape a text for a regular expression. */
function escape(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A list of names of a step: "A", "B" and "C" -> ['A', 'B', 'C']. */
function names(text) {
  return [...String(text).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

/** Wait until fn() gives a truthy value (polled every 100 ms within the budget); returns the last value. */
async function until(fn, budget = WAIT.element) {
  const end = Date.now() + budget;
  let value;
  for (;;) {
    try { value = await fn(); } catch (e) { value = undefined; }
    if (value || Date.now() > end) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** A page's or an element's text, its whitespace folded. */
async function text(locator) {
  return (await locator.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
}

/** The browser's sign-in token now (localStorage), noted as a secret; '' when there is none. */
async function noteToken(world) {
  if (!world.page) return '';
  let token = '';
  try {
    token = await world.page.evaluate((key) => window.localStorage.getItem(key) || '', TOKEN_KEY);
  } catch (e) { return ''; }
  if (token) {
    for (const t of [token, token.replace(/^"|"$/g, '')]) if (t.length >= 6 && !world.waSecrets.includes(t)) world.waSecrets.push(t);
  }
  return token;
}

/** Open an address of the app; a navigation the app's own redirect cut short (net::ERR_ABORTED) is tried again. */
async function go(page, url) {
  for (let i = 0; i < 3; i += 1) {
    try { return await page.goto(url, { waitUntil: 'domcontentloaded' }); } catch (e) {
      if (!/ERR_ABORTED|interrupted by another navigation/.test(String(e.message)) || i === 2) throw e;
      await page.waitForLoadState('domcontentloaded').catch(() => {});
    }
  }
  return null;
}

/**
 * Sign in on the page as a user: the sign-in form (username and password), sent, and waited for until the page has
 * left the sign-in page. A browser signed in already is signed out first.
 */
async function signIn(world, username, secret) {
  const page = world.page;
  await go(page, `${base(world)}/login`);
  const user = page.locator('[data-test="input-username"] input');
  if (!(await user.waitFor({ state: 'visible', timeout: WAIT.form }).then(() => true, () => false))) {
    await signOut(world);
    await go(page, `${base(world)}/login`);
    await user.waitFor({ state: 'visible', timeout: WAIT.form });
  }
  await user.fill(username);
  // The password set on the field itself, not typed by an action: an action's arguments are what a trace (when a
  // project turns tracing on) keeps.
  await page.locator('[data-test="input-password"] input').evaluate((input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, secret);
  world.waSignedIn = true;
  world.waUser = username;
  await page.locator('[data-test="button-submit"]').click();
  const left = await until(() => !/^\/login\/?$/.test(new URL(page.url()).pathname), WAIT.form);
  // The app stores its token as it leaves the sign-in page: waited for, so the next step finds the browser signed in.
  if (left) {
    await until(() => noteToken(world), WAIT.element);
    // And the app has drawn its signed-in frame (its profile menu): the sign-in is done, not half-way.
    await profileButton(world).waitFor({ state: 'visible', timeout: WAIT.element }).catch(() => {});
  }
  if (!left) {
    const said = (await text(page.locator('body'))).match(/Incorrect username and\/or password\.?|Required/i);
    throw failure(page, `The web analytics did not sign "${username}" in: ${said ? said[0] : 'the sign-in page came back'}.`, {
      hint: 'Check the user\'s name and password (the admin\'s in its password file), and that the default password was replaced.',
    });
  }
}

/**
 * The profile menu's button: its data-test on 3.5, else (3.4) the button that carries the signed-in user's name.
 */
function profileButton(world) {
  const page = world.page;
  const byName = world.waUser ? page.getByRole('button', { name: world.waUser, exact: true }) : page.locator('[data-test="button-profile"]');
  return page.locator('[data-test="button-profile"]').or(byName).filter({ visible: true }).first();
}

/** Sign out on the page: the profile menu's "Logout", waited for until the sign-in page answers. */
async function signOut(world) {
  const page = world.page;
  const profile = profileButton(world);
  if (!(await profile.isVisible().catch(() => false))) {
    await go(page, `${base(world)}/websites`);
    if (!(await profile.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false))) return false;
  }
  await profile.click();
  await page.getByRole('menuitem', { name: /Logout/i }).click();
  await page.waitForURL((u) => /^\/login\/?$/.test(u.pathname), { timeout: WAIT.form }).catch(() => {});
  // Signed out: the sign-in page's own check is answered 401 again, as before the first sign-in.
  world.waSignedIn = false;
  return true;
}

/**
 * The admin's own request context: the app's REST API with a token of its own (the admin signed in through the API),
 * never the page's. Made once a scenario, closed at its end.
 */
async function api(world) {
  if (world.waApi) return world.waApi;
  const anon = await playwrightRequest.newContext({ baseURL: base(world), ignoreHTTPSErrors: true });
  let res;
  try {
    res = await anon.post('/api/auth/login', { data: { username: settings(world).username, password: adminPassword(world) }, timeout: WAIT.request, failOnStatusCode: false });
  } catch (e) {
    await anon.dispose();
    throw failure(world.page, `The web analytics did not answer at ${base(world)}: ${hide(world, e.message).split('\n')[0]}`, { hint: 'Check that it is up at the launch URL.' });
  }
  if (res.status() !== 200) {
    await anon.dispose();
    throw failure(world.page, `The web analytics' API did not take its admin "${settings(world).username}" (it answered ${res.status()}).`, { hint: 'Check worldParameters.webAnalytics.username and the admin\'s password file.' });
  }
  const body = await res.json();
  await anon.dispose();
  world.waSecrets.push(body.token);
  world.waAdminId = body.user && body.user.id;
  world.waApi = await playwrightRequest.newContext({ baseURL: base(world), ignoreHTTPSErrors: true, extraHTTPHeaders: { Authorization: `Bearer ${body.token}`, Accept: 'application/json' } });
  return world.waApi;
}

/** A request context of no one (no token): what a visitor's tracker sends from, made once a scenario. */
async function visitorRequests(world) {
  if (!world.waVisitor) world.waVisitor = await playwrightRequest.newContext({ baseURL: base(world), ignoreHTTPSErrors: true });
  return world.waVisitor;
}

/** A JSON answer of the API (GET), or a failure naming what was asked. */
async function apiGet(world, url) {
  const ctx = await api(world);
  const res = await ctx.get(url, { timeout: WAIT.request, failOnStatusCode: false });
  if (res.status() !== 200) throw failure(world.page, `The web analytics' API answered ${res.status()} to ${url.split('?')[0]}.`, { hint: 'Check that its admin can sign in and sees this.' });
  return res.json();
}

/** A request of the API with a JSON body: [status, body]. */
async function apiSend(world, method, url, data) {
  const ctx = await api(world);
  const res = await ctx.fetch(url, { method, data, timeout: WAIT.request, failOnStatusCode: false, headers: { 'Content-Type': 'application/json' } });
  let body = {};
  try { body = await res.json(); } catch (e) { body = {}; }
  return [res.status(), body];
}

/** The websites of this exact name (letter case aside): [{ id, name, domain }]. */
async function websitesNamed(world, name) {
  const data = await apiGet(world, `/api/websites?pageSize=200&search=${encodeURIComponent(name)}`);
  const list = Array.isArray(data) ? data : (data.data || []);
  return list.filter((w) => String(w.name).toLowerCase() === String(name).toLowerCase());
}

/** The one website of this exact name: refused when there is none, or more than one. */
async function oneWebsite(world, name) {
  const found = await websitesNamed(world, name);
  if (!found.length) throw failure(world.page, `The web analytics has no website "${name}".`, { hint: 'Name a website by its exact name, as its list shows it.' });
  if (found.length > 1) throw failure(world.page, `The web analytics has ${found.length} websites named "${name}": a step acts on one website only, never on a guess.`, { hint: 'Give the websites different names, or name another one.' });
  return found[0];
}

/** The users of this exact name: [{ id, username, role }]. */
async function usersNamed(world, name) {
  const data = await apiGet(world, `/api/admin/users?pageSize=200&search=${encodeURIComponent(name)}`);
  const list = Array.isArray(data) ? data : (data.data || []);
  return list.filter((u) => String(u.username).toLowerCase() === String(name).toLowerCase());
}

/**
 * Every secret out of webship-js's list of the browser's errors, in place, and the errors the app is known to log taken
 * out of it, as many as were seen happen and no more:
 * - its sign-in page's own check, /api/auth/verify answered 401, while the browser is signed out (before a sign-in, or
 *   after a sign out): noted when the response came, so a sign-in a moment later does not change what it was;
 * - a sign-in the scenario means to be refused (the refusal step): /api/auth/login answered 401, and the page's own
 *   "Unauthorized" it raises for it.
 * Any other 401, or one of these at another time, stays an error like any other.
 */
function redactErrors(world) {
  const left = { verify: world.waExpected ? world.waExpected.verify : 0, refusal: world.waExpected ? world.waExpected.refusal : 0, raised: world.waExpected ? world.waExpected.refusal : 0 };
  const kept = [];
  for (const e of world._jsErrors || []) {
    if (e.message) e.message = hide(world, e.message);
    if (e.url) e.url = hide(world, e.url);
    const msg = String(e.message || '');
    const where = String(e.url || '');
    if (e.type === 'console.error' && /status of 401\b/.test(msg) && where === `${base(world)}/api/auth/verify` && left.verify > 0) { left.verify -= 1; world.waKnownErrors += 1; continue; }
    if (e.type === 'console.error' && /status of 401\b/.test(msg) && where === `${base(world)}/api/auth/login` && left.refusal > 0) { left.refusal -= 1; world.waKnownErrors += 1; continue; }
    if (e.type === 'pageerror' && msg.trim() === 'Unauthorized' && left.raised > 0) { left.raised -= 1; world.waKnownErrors += 1; continue; }
    kept.push(e);
  }
  if (world._jsErrors) world._jsErrors.splice(0, world._jsErrors.length, ...kept);
  if (world.waExpected) { world.waExpected.verify = left.verify; world.waExpected.refusal = Math.min(left.refusal, left.raised); }
}

// What the browser asked for, by address: for the step that checks no request went anywhere but the app.
Before(async function () {
  current = this;
  this.waSecrets = [];
  this.waApi = null;
  this.waVisitor = null;
  this.waAdminId = '';
  this.waWebsites = [];     // names of the websites the scenario made
  this.waUsers = {};        // { name: password } of the users the scenario made
  this.waRequests = [];
  this.waSignedIn = false;
  this.waKnownErrors = 0;
  this.waExpected = { verify: 0, refusal: 0 };   // the known errors seen, noted when they happen
  this.waRefusing = false;
  const page = this.page;
  if (page) page.on('request', (r) => { this.waRequests.push(r.url()); });
  if (page) {
    page.on('response', (r) => {
      try {
        const url = r.url();
        if (r.status() !== 401 || !this.parameters || !this.parameters.launchUrl) return;
        if (url === `${base(this)}/api/auth/verify` && !this.waSignedIn) this.waExpected.verify += 1;
        if (url === `${base(this)}/api/auth/login` && this.waRefusing) this.waExpected.refusal += 1;
      } catch (e) { /* the page is gone */ }
    });
  }
  if (page && settings(this).blockOutsideRequests && (this.parameters || {}).launchUrl) {
    const own = new URL(base(this)).origin;
    await page.context().route('**/*', (route) => {
      const u = route.request().url();
      return (!/^https?:/.test(u) || new URL(u).origin === own) ? route.continue() : route.abort();
    });
  }
});

AfterStep(async function () {
  await noteToken(this);
  redactErrors(this);
});

// What a scenario made, removed through the admin's API, each by its exact name and only when exactly one has it; the
// admin is never touched. Then the browser's errors once more without secrets, and the known errors counted.
After(async function () {
  await noteToken(this);
  const made = this.waWebsites.length || Object.keys(this.waUsers).length;
  if (made && settings(this).passwordFile) {
    try {
      for (const name of this.waWebsites) {
        const found = await websitesNamed(this, name);
        if (found.length === 1) await apiSend(this, 'DELETE', `/api/websites/${found[0].id}`);
        else if (found.length > 1) console.log(`Not removed: ${found.length} websites are named "${name}", and the pack removes one it can name, never a guess.`);
      }
      for (const name of Object.keys(this.waUsers)) {
        if (name.toLowerCase() === settings(this).username.toLowerCase()) continue;
        const found = (await usersNamed(this, name)).filter((u) => u.id !== this.waAdminId);
        if (found.length === 1) await apiSend(this, 'DELETE', `/api/users/${found[0].id}`);
      }
    } catch (e) { /* the app is gone: nothing to remove */ }
  }
  if (this.waApi) await this.waApi.dispose().catch(() => {});
  if (this.waVisitor) await this.waVisitor.dispose().catch(() => {});
  this.waApi = null;
  this.waVisitor = null;
  redactErrors(this);
  if (this.waKnownErrors && this.attach) this.attach(`The sign-in page's /api/auth/verify 401 before a sign-in, let through: ${this.waKnownErrors}.`, 'text/plain');
});

// The steps this pack shares with the packs of other web analytics systems run this pack's implementation when the
// site is this system: its heartbeat answers 200 at /api/heartbeat (web-analytics-shared.js).
require('./web-analytics-shared').sharedSystem('umami', async (world, address) => {
  const response = await world.context.request.get(`${address}/api/heartbeat`, { failOnStatusCode: false, timeout: 10000 });
  return response.status() === 200;
});

module.exports = {
  WAIT, TOKEN_KEY, settings, base, adminPassword, newPassword, hide, escape, names, until, text, noteToken, signIn,
  signOut, profileButton, api, visitorRequests, apiGet, apiSend, websitesNamed, oneWebsite, usersNamed, redactErrors, go, failure, friendly,
};
