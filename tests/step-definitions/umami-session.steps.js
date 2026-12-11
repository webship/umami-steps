'use strict';

// Signing in and out of the web analytics, a sign-in refused, the sign-in token kept safe, the users a scenario makes
// (through the admin's own dialog, removed at its end), and no request anywhere but the app.

const { Given, When, Then } = require('@cucumber/cucumber');
const shared = require('./web-analytics-shared').sharedKeywords('umami', require('@cucumber/cucumber'));
const h = require('./umami-support');

/**
 * Sign in as the web analytics' admin (worldParameters.webAnalytics.username, "admin" by default), the password read
 * from its file (UMAMI_PASSWORD_FILE, or worldParameters.webAnalytics.passwordFile), set on its field from inside the
 * page. The step waits until the app has left its sign-in page.
 *
 * Example #1: Given I am signed in to the web analytics as its admin
 * Example #2: And I am signed in to the web analytics as its admin
 * Example #3: Given we are signed in to the web analytics as its admin
 * Example #4: And we are signed in to the web analytics as its admin
 * Example #5: * I am signed in to the web analytics as its admin
 *
 */
Given(/^(?:I am|we are) signed in to the web analytics as its admin$/, async function () {
  await h.signIn(this, h.settings(this).username, h.adminPassword(this));
});

/**
 * Sign in as a user the scenario made ("the web analytics has a user …"), its random password from the scenario's
 * memory.
 *
 * Example #1: Given I am signed in to the web analytics as "plot-keeper"
 * Example #2: And I am signed in to the web analytics as "treasurer"
 * Example #3: Given we are signed in to the web analytics as "secretary"
 * Example #4: And we are signed in to the web analytics as "plot-keeper"
 * Example #5: * I am signed in to the web analytics as "visitor-counter"
 *
 * Fails with: The scenario has made no user "nobody-here", so its password is not known.
 * Hint: Make it first: Given the web analytics has a user "nobody-here" with the role "View only".
 */
Given(/^(?:I am|we are) signed in to the web analytics as "([^"]+)"$/, async function (name) {
  const password = this.waUsers[name];
  if (!password) throw h.failure(this.page, `The scenario has made no user "${name}", so its password is not known.`, { hint: `Make it first: Given the web analytics has a user "${name}" with the role "View only".` });
  await h.signIn(this, name, password);
});

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { When } = shared;
/**
 * Sign out of the web analytics: the profile menu's "Logout"; the step waits until the sign-in page answers.
 *
 * Example #1: When I sign out of the web analytics
 * Example #2: And I sign out of the web analytics
 * Example #3: When we sign out of the web analytics
 * Example #4: Then I sign out of the web analytics
 * Example #5: * we sign out of the web analytics
 *
 */
When(/^(?:I|we) sign out of the web analytics$/, async function () {
  if (!(await h.signOut(this))) throw h.failure(this.page, 'Nobody is signed in to the web analytics: there is no profile menu to sign out from.', { hint: 'Sign in first.' });
});
}

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { Then } = shared;
/**
 * The browser is signed out: it holds no sign-in token (the app's "umami.auth" in localStorage is gone), and the app's
 * website list sends it to the sign-in page.
 *
 * Example #1: Then I should be signed out of the web analytics
 * Example #2: And I should be signed out of the web analytics
 * Example #3: Then we should be signed out of the web analytics
 * Example #4: And we should be signed out of the web analytics
 * Example #5: * I should be signed out of the web analytics
 *
 * Fails with: The web analytics still has a signed-in browser
 * Hint: Sign out first: "When I sign out of the web analytics" (the app clears its token then).
 */
Then(/^(?:I|we) should be signed out of the web analytics$/, async function () {
  const page = this.page;
  const token = await h.noteToken(this);
  await h.go(page, `${h.base(this)}/websites`);
  const out = !token && await h.until(() => /^\/login\/?$/.test(new URL(page.url()).pathname));
  if (!out) throw h.failure(page, `The web analytics still has a signed-in browser${token ? ' (its sign-in token is still kept)' : ''}`, { hint: 'Sign out first: "When I sign out of the web analytics" (the app clears its token then).' });
});
}

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { Then } = shared;
/**
 * The web analytics refuses to sign in a user with a wrong password: its sign-in page stays, says "Incorrect username
 * and/or password.", and the browser holds no token. The wrong password is made by the step (never a real one).
 *
 * Example #1: Then the web analytics should refuse "admin" with a wrong password
 * Example #2: And the web analytics should refuse "admin" with a wrong password
 * Example #3: Then the web analytics should refuse "plot-keeper" with a wrong password
 * Example #4: And the web analytics should refuse "treasurer" with a wrong password
 * Example #5: * the web analytics should refuse "secretary" with a wrong password
 *
 */
Then(/^the web analytics should refuse "([^"]+)" with a wrong password$/, async function (name) {
  const page = this.page;
  let refused = false;
  // The app answers the refused sign-in 401, and its page raises "Unauthorized" for it: expected here, and only here.
  this.waRefusing = true;
  try { await h.signIn(this, name, h.newPassword(this)); } catch (e) { refused = /Incorrect username/i.test(e.message); }
  this.waRefusing = false;
  this.waSignedIn = false;
  if (!refused) throw h.failure(page, `The web analytics did not refuse "${name}" with a wrong password, as it should.`, { hint: 'The sign-in page says "Incorrect username and/or password." for a wrong one.' });
  if (await h.noteToken(this)) throw h.failure(page, 'The web analytics refused the sign-in, yet the browser holds a sign-in token.', { hint: 'A refused sign-in must leave no token.' });
});
}

/**
 * The web analytics keeps its sign-in safe for the page's scheme, as it really keeps it: its token in the browser's
 * localStorage ("umami.auth"), where the page's own script reads it, not in a cookie. So: a token is kept after a
 * sign-in, never in the address bar, no cookie carries it, and on https any cookie the app sets is Secure (on plain
 * http none needs to be). The token itself is never shown.
 *
 * Example #1: Then the web analytics' sign-in should be kept safe for its scheme
 * Example #2: And the web analytics' sign-in should be kept safe for its scheme
 * Example #3: Then the web analytics' sign-in should be kept safe for its scheme
 * Example #4: And the web analytics' sign-in should be kept safe for its scheme
 * Example #5: * the web analytics' sign-in should be kept safe for its scheme
 *
 * Fails with: The web analytics keeps no sign-in token.
 * Hint: Sign in first: the token comes with a sign-in.
 */
Then(/^the web analytics' sign-in should be kept safe for its scheme$/, async function () {
  const page = this.page;
  const https = new URL(h.base(this)).protocol === 'https:';
  const token = await h.until(() => h.noteToken(this), 5000);
  if (!token) throw h.failure(page, 'The web analytics keeps no sign-in token.', { hint: 'Sign in first: the token comes with a sign-in.' });
  const raw = token.replace(/^"|"$/g, '');
  const wrong = [];
  if (page.url().includes(raw) || this.waRequests.some((u) => u.includes(raw))) wrong.push('the token is in an address');
  const cookies = await page.context().cookies(h.base(this));
  for (const c of cookies) {
    if (c.value && (c.value.includes(raw) || raw.includes(c.value))) wrong.push(`the cookie ${c.name} carries the token`);
    if (https && !c.secure) wrong.push(`the cookie ${c.name} is not Secure on https`);
  }
  if (wrong.length) throw h.failure(page, `The web analytics' sign-in is not kept safe for ${https ? 'https' : 'http'}: ${wrong.join('; ')}.`, { hint: 'The token belongs in the page\'s own storage only; a cookie on https must be Secure.' });
});

/**
 * The web analytics has a user of this name and role ("Admin", "User" or "View only"): made through the admin's own
 * "Create user" dialog with a random password kept in memory for the scenario, and removed at its end (by its exact
 * name; the admin is never touched). A user of this name already there is refused: a scenario never takes one over.
 *
 * Example #1: Given the web analytics has a user "plot-keeper" with the role "View only"
 * Example #2: And the web analytics has a user "treasurer" with the role "User"
 * Example #3: Given the web analytics has a user "secretary" with the role "View only"
 * Example #4: And the web analytics has a user "visitor-counter" with the role "User"
 * Example #5: * the web analytics has a user "deputy" with the role "Admin"
 *
 */
Given(/^the web analytics has a user "([a-z0-9][a-z0-9_.-]{2,40})" with the role "(Admin|User|View only)"$/, async function (name, role) {
  if ((await h.usersNamed(this, name)).length) {
    throw h.failure(this.page, `The web analytics already has a user "${name}": a scenario makes its own users, never takes one over.`, { hint: 'Name another user, or remove that one.' });
  }
  const page = this.page;
  const password = h.newPassword(this);
  await h.go(page, `${h.base(this)}/admin/users`);
  const create = page.locator('[data-test="button-create-user"]').or(page.getByRole('button', { name: 'Create user', exact: true })).first();
  await create.waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {
    throw h.failure(page, 'The web analytics offers no "Create user" here.', { hint: 'Only its admin makes users: sign in as its admin first.' });
  });
  await create.click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[data-test="input-username"] input, input[name="username"]').first().fill(name);
  await dialog.locator('input[name="password"]').evaluate((input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, password);
  await dialog.getByRole('combobox').first().click();
  await page.getByRole('option', { name: role, exact: true }).click();
  this.waUsers[name] = password;
  await dialog.locator('[data-test="button-submit"]').click();
  const made = await h.until(async () => (await h.usersNamed(this, name)).length === 1, h.WAIT.request);
  if (!made) throw h.failure(page, `The web analytics did not make the user "${name}".`, { hint: 'Check the dialog\'s message (a name taken, a password too short).' });
  await dialog.waitFor({ state: 'hidden', timeout: h.WAIT.element }).catch(() => {});
});

/**
 * The web analytics' users list shows this user with this role (the admin's Users page).
 *
 * Example #1: Then the web analytics should list the user "plot-keeper" as "View only"
 * Example #2: And the web analytics should list the user "treasurer" as "User"
 * Example #3: Then the web analytics should list the user "admin" as "Admin"
 * Example #4: And the web analytics should list the user "secretary" as "View only"
 * Example #5: * the web analytics should list the user "deputy" as "Admin"
 *
 * Fails with: The web analytics does not list the user "admin" as "View only"
 * Hint: Check the user's name and role on its Users page (the admin's).
 */
Then(/^the web analytics should list the user "([^"]+)" as "(Admin|User|View only)"$/, async function (name, role) {
  const page = this.page;
  await h.go(page, `${h.base(this)}/admin/users`);
  const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) }).first();
  const ok = await h.until(async () => (await row.count()) > 0 && new RegExp(`\\b${h.escape(role)}\\b`).test(await h.text(row)));
  if (!ok) throw h.failure(page, `The web analytics does not list the user "${name}" as "${role}"`, { hint: 'Check the user\'s name and role on its Users page (the admin\'s).' });
});

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { Then } = shared;
/**
 * No request of the browser went anywhere but the web analytics' own address during the scenario (no favicon service,
 * no telemetry, no font or script elsewhere).
 *
 * Example #1: Then the web analytics should make no outside requests
 * Example #2: And the web analytics should make no outside requests
 * Example #3: Then the web analytics should make no outside requests
 * Example #4: And the web analytics should make no outside requests
 * Example #5: * the web analytics should make no outside requests
 *
 * Fails with: The browser asked for an address outside the web analytics
 * Hint: Set the app's FAVICON_URL to its own icon, and turn its telemetry and update check off.
 */
Then(/^the web analytics should make no outside requests$/, async function () {
  const own = new URL(h.base(this)).origin;
  const outside = [...new Set(this.waRequests.filter((u) => /^https?:/.test(u) && new URL(u).origin !== own))];
  if (outside.length) {
    throw h.failure(this.page, `The browser asked for an address outside the web analytics: ${outside.slice(0, 5).map((u) => h.hide(this, u)).join(', ')}`, { hint: 'Set the app\'s FAVICON_URL to its own icon, and turn its telemetry and update check off.' });
  }
});
}

// Shared with the other web analytics packs: registered once for all of them, and run for the system the
// site is (web-analytics-shared.js).
{
const { Then } = shared;
/**
 * The web analytics offers (or does not offer) a button of this name on its website list to the signed-in user: what a
 * user's role lets it do ("Add website" for a user who may add websites, not for a view-only one).
 *
 * Example #1: Then the web analytics should offer "Add website"
 * Example #2: And the web analytics should not offer "Add website"
 * Example #3: Then the web analytics should not offer "Add website"
 * Example #4: And the web analytics should offer "Add website"
 * Example #5: * the web analytics should not offer "Add website"
 *
 * Fails with: The web analytics offers "Add website"
 * Hint: The signed-in user's role lets it: check the role of the user the scenario signed in as.
 */
Then(/^the web analytics should (not )?offer "([^"]+)"$/, async function (not, label) {
  const page = this.page;
  await h.go(page, `${h.base(this)}/websites`);
  await h.profileButton(this).waitFor({ state: 'visible', timeout: h.WAIT.element });
  await page.getByRole('row').first().waitFor({ state: 'visible', timeout: h.WAIT.element }).catch(() => {});
  const button = page.getByRole('button', { name: label, exact: true });
  if (not) {
    await page.waitForTimeout(500);
    if (await button.isVisible().catch(() => false)) throw h.failure(page, `The web analytics offers "${label}"`, { hint: 'The signed-in user\'s role lets it: check the role of the user the scenario signed in as.' });
  } else if (!(await h.until(() => button.isVisible()))) {
    throw h.failure(page, `The web analytics does not offer "${label}"`, { hint: 'The signed-in user\'s role does not let it, or the label differs.' });
  }
});
}
