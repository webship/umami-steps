# umami-steps

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/umami-steps) · [GitHub](https://github.com/webship/umami-steps) · [Issues](https://github.com/webship/umami-steps/issues) · [Releases](https://github.com/webship/umami-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/umami-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

<p align="center"><img src="https://raw.githubusercontent.com/webship/umami-steps/2.0.x/assets/logo.svg" alt="Umami logo: this pack supports Umami" width="96"></p>

Cucumber step definitions for Umami, for [webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser
automation harness built on Playwright and Cucumber-js.

Umami counts a website's visitors without cookies on the visitor's side: a small tracker sends each page view to the
app, which shows the views, visitors, pages and referrers. The steps drive its own pages the way a person does, and
keep every password and its sign-in token out of their words, their messages, their failures and the reports:

- **signing in and out:** as the admin (its password read from a file only you can read) or as a user the scenario
  made; the check that the browser is signed out (its token gone); a wrong password refused; the sign-in token kept
  safe for the scheme;
- **users:** made through the admin's own "Create user" dialog with a role (Admin, User or View only) and a random
  password kept in memory, listed with their role, and what a role offers (a view-only user has no "Add website");
- **websites:** added through the "Add website" dialog, listed or not, renamed or given another domain in their
  settings, their tracking code (the app's tracker, the website's id), deleted with the word DELETE typed as the app asks;
- **page views:** sent the way the app's tracker sends them (its /api/send, a made-up visitor each), to the app's own
  address only;
- **icons:** a website's icon drawn beside its name, from the app itself;
- **stats:** the views, visitors and visits of a website's overview, its Pages table, its referrers, and the overview
  filtered by a path;
- **the app as a whole:** no request of the browser anywhere but the app.

Every website and user a scenario makes is removed at its end, through the admin's API, each by its exact name: the
admin is never touched.

No step phrase names the platform: a scenario reads `When I add the website "Garden Club" for the domain
"garden.example"` and `Then the website "Garden Club" should count 3 views`.

## Requirements

- Node.js 24 or newer.
- webship-js 2.0.20 or newer.
- An Umami app and its admin's password in a file only you can read. The pack is proven on Umami **3.5.1** (the latest)
  and **3.4.1** (the minor before), from the official image on GHCR by digest, with PostgreSQL 17.

## Install

```bash
npm install --save-dev webship-js @webship-js/umami-steps
```

List its step definitions in `cucumber.js`, after webship-js's own, and tell it the admin and where its password is:

```js
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/umami-steps/tests/step-definitions/**/*.js',
  'tests/step-definitions/**/*.js',
],
worldParameters: {
  launchUrl: 'https://stats.ddev.site',
  webAnalytics: {
    username: 'admin',
    passwordFile: '.webship-umami/admin-password',   // or UMAMI_PASSWORD_FILE in the environment
  },
},
```

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-umami`](https://webship.co/docs/webship-workspace/1.0.x/plugins/umami) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-umami#install).

## Quick start

```gherkin
Feature: A new website is counted

  Scenario: Page views sent to a new website
    Given I am signed in to the web analytics as its admin
    When I add the website "Seed Swap" for the domain "seeds.example"
    And I send page views of "/", "/swaps" and "/swaps" to the website "Seed Swap"
    Then the website "Seed Swap" should count 3 views
    And the pages of the website "Seed Swap" should list "/swaps" with 2 visitors
```

## From nothing to a green run

```bash
git clone https://github.com/webship/umami-steps.git && cd umami-steps
npm ci && npx playwright install chromium
( umask 077 ; openssl rand -hex 16 > ~/.umami-demo-password ; openssl rand -hex 32 > ~/.umami-demo-secret )
UMAMI_DEMO_PASSWORD_FILE=~/.umami-demo-password UMAMI_DEMO_SECRET_FILE=~/.umami-demo-secret \
  bash .github/scripts/build-demo.sh 3.5.1          # the demo at http://127.0.0.1:8792 (3.4.1: 8793, LINE=3.4.1)
UMAMI_PASSWORD_FILE=~/.umami-demo-password npx cucumber-js
UMAMI_PASSWORD_FILE=~/.umami-demo-password npm run test:must-fail
bash .github/scripts/remove-demo.sh 3.5.1
```

### The demo

`.github/scripts/build-demo.sh` runs the official image by digest (its Next.js server; its start runs the database's
migrations) with PostgreSQL 17 by digest beside it, on a network of their own, capped at 768 MB and 384 MB:

- **No default password.** The app seeds its admin as admin / umami. `demo/umami-demo.py` (Python's standard library,
  run on this machine against the demo's API) replaces that password at once with the one in your file, read on its
  input, never on a command line; signing in with the default is refused from then on.
- **Made-up data, sent to the demo only.** The script makes the website "Allotment Society" (allotment.example, a
  made-up domain) and sends it nine page views of four made-up visitors (from search.example and news.example), the way
  its tracker sends them.
- **No outside request.** Its telemetry and update check are off (`DISABLE_TELEMETRY`, `DISABLE_UPDATES`), and the icons
  of its websites come from the app itself (`FAVICON_URL=/favicon.ico`): by default it would load each website's icon
  from a favicon service elsewhere.

### What the suite tests

7 scenarios in `tests/features/`: the admin's session and its token, a wrong password refused, a view-only user who may
not add a website, a website added, given its tracking code, renamed and deleted, page views sent to a new website and
counted, the demo website's overview and its Pages table filtered by a path. Run twice, it passes twice: what a
scenario makes is removed at its end. The scenarios tagged `@demo` read the demo's own website; the others hold on any
app, a new one too (the Webship Workspace's plugin proves it so).

## Users and roles

The accounts this suite signs in as, each with a real role of Umami (the build makes them with its own tools).

| User | Role in Umami | What they can do |
| --- | --- | --- |
| `admin` | admin | Everything, users |
| `viewer` | view-only | Views website stats |

Roles as Umami documents them: https://docs.umami.is/docs/add-a-user

## Settings

All in `worldParameters.webAnalytics` of `cucumber.js`:

| Setting | Default | What it is |
| --- | --- | --- |
| `username` | `admin` | The admin's username. |
| `passwordFile` | (none) | A file holding the admin's password; `UMAMI_PASSWORD_FILE` in the environment wins. |
| `blockOutsideRequests` | `false` | Abort every request of the browser to another address than the app's (each still noted). The pack's own suite sets it. |

And `worldParameters.webAnalyticsSystem` (`"umami"`), only for a project that loads another web analytics pack too: see [Phrases shared with other packs](#phrases-shared-with-other-packs).

## Steps

### `umami-session.steps.js` (10)

- `Given I am signed in to the web analytics as its admin`
- `Given I am signed in to the web analytics as "<user>"` (a user the scenario made)
- `When I sign out of the web analytics`
- `Then I should be signed out of the web analytics`
- `Then the web analytics should refuse "<user>" with a wrong password`
- `Then the web analytics' sign-in should be kept safe for its scheme`
- `Given the web analytics has a user "<name>" with the role "<Admin|User|View only>"`
- `Then the web analytics should list the user "<name>" as "<role>"`
- `Then the web analytics should offer "<button>"` / `should not offer`
- `Then the web analytics should make no outside requests`

### `umami-websites.steps.js` (11)

- `When I add the website "<name>" for the domain "<domain>"`
- `Then the web analytics should list the website "<name>"` / `should not list`
- `When I change the name of the website "<name>" to "<new>"` (or `the domain`)
- `Then the website "<name>" should show its icon` (drawn, and from the app itself)
- `Then the tracking code of the website "<name>" should load the tracker`
- `When I delete the website "<name>"`
- `When I send page views of "<path>" and "<path>" to the website "<name>"`
- `Then the website "<name>" should count <n> views` (or `visitors`, `visits`; optionally `at least`)
- `Then the pages of the website "<name>" should list "<path>" with <n> visitors`
- `Then the referrers of the website "<name>" should list "<domain>"`
- `When I filter the stats of the website "<name>" by the path "<path>"`

Each step's JSDoc in `tests/step-definitions/` gives five examples of its phrasing.

### The overview's numbers count up

The overview's cards count up from 0 to their value when they appear. A step takes a number only once it has stayed
the same for a second, and a page view just sent is waited for (the overview read again) within the step's budget.

### Page views go to the app only

The tracker step posts to the app's own `/api/send`, from a request context of no one (no token), each page view a
made-up visitor (a browser's user agent of its own). It takes paths only, never another address, so a project cannot
point it at a real site by mistake.

## Secrets

- The app keeps its sign-in token in the browser's localStorage (`umami.auth`), not in a cookie: the pack treats it as
  a session cookie. It is noted as a secret the moment it is there, masked in every failure (with webship-js's own
  `Page:` line), in webship-js's list of the browser's errors and in the reports, and never printed. Signing out clears
  it (the steps check).
- "Kept safe for its scheme" checks what really exists: a token after a sign-in, never in an address, carried by no
  cookie, and on https no cookie of the app without Secure (the app sets none; there is no cookie to flag).
- Passwords: the admin's read from its file at the run; a scenario user's random, in memory for the scenario. A
  password is set on its field from inside the page, never through an action that types it: `npm run test:secrets`
  fails on a `fill`, `type` or `pressSequentially` of a password.
- The admin's API requests (to find a website or a user by its exact name, and to remove what a scenario made) use a
  token of their own, in Playwright's own request context, never the page.
- No Playwright trace and no HAR file, and the pack writes no storage-state file.
- `npm run test:must-fail` scans the runs' output, the reports, any page capture and any storage-state file for the
  admin's password and the shapes of a sign-in token (a JWT, a bearer header, the stored `umami.auth`).

## The browser's errors

The pack's own suite fails on any error of the browser, with two exceptions the app is known to make, each let through
only as many times as it was seen happen, and counted in the report:

- while the browser is signed out, the sign-in page asks `/api/auth/verify` whether it holds a token, and is answered
  401 (that exact address and status);
- in the step that means a sign-in to be refused, `/api/auth/login` answered 401, and the page's own "Unauthorized".

Any other 401, or one of these at another time, fails the scenario.

## What a run leaves behind

The reports in `tests/reports/`, and a screenshot of a failed step in `screenshots/`. On the app: nothing — the
websites and users a scenario made are removed at its end. The page views it sent stay in the app's statistics (they
are its data, as a visitor's would be).

## Licence of the platform

Umami is MIT. The flows of its own Playwright e2e suite (`tests/e2e`: login and logout, wrong credentials, websites
added, edited and deleted, users made, given a view-only role and deleted) were read and turned into steps written here;
the pack carries no code of it.

## Phrases shared with other packs

Nine phrases are the same in the packs of other web analytics systems (`@webship-js/matomo-steps` and
`@webship-js/umami-steps`), so a feature reads the same whichever system it tests:

- `When I sign out of the web analytics`
- `Then I should be signed out of the web analytics`
- `Then the web analytics should refuse "…" with a wrong password`
- `Then the web analytics should make no outside requests`
- `Then the web analytics should (not) list the website "…"`
- `When I add the website "…" for the domain "…"`
- `When I delete the website "…"`
- `Then the tracking code of the website "…" should load the tracker`
- `Then the web analytics should (not) offer "…"`

Each pack carries the same `tests/step-definitions/web-analytics-shared.js`. A shared phrase is registered with
Cucumber once, by the pack that loads first, and each pack adds its own implementation, so a project can load both
packs with no ambiguous step. A shared step runs the implementation of the system the site is:

1. `worldParameters.webAnalyticsSystem` in `cucumber.js` (`"matomo"` or `"umami"`), when it is set;
2. else the only pack loaded;
3. else the pack whose probe recognises the site at `launchUrl` (Matomo: `/matomo.js` is its tracker; Umami:
   `/api/heartbeat` answers 200), asked once per address and run.

A project that tests both systems runs each against its own `launchUrl` (a profile each). When the probes cannot tell,
the step fails and asks for `webAnalyticsSystem`. In Cucumber's output a shared step's location is
`web-analytics-shared.js`.

## Testing this package

```bash
npm run test:examples     # each step's five examples match its own definition only
npm run test:paths        # a feature named on the command line runs alone
npm run test:secrets      # no step types a password through an action (a trace would keep it)
npx cucumber-js --dry-run # no undefined or ambiguous step
npx cucumber-js           # the suite (the demo up, UMAMI_PASSWORD_FILE set)
npm run test:must-fail    # the assertions that must fail, each with its message and a hint, and the leak scan
```

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.
