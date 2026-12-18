# About this fork

This is [joshlove007/Organizr](https://github.com/joshlove007/Organizr), a fork of [causefx/Organizr](https://github.com/causefx/Organizr). It adds SSO features and a more modern, easier-to-use interface, while still syncing cleanly from upstream (`.github/workflows/sync-upstream.yml` opens a PR when causefx publishes changes).

## Rules that keep upstream syncs easy

1. **New UI work goes in new files, not upstream ones.**
   - Styles: `css/fork/*.css` (always loaded) or `css/themes/*.css` (a selectable theme; Organizr only offers themes listed in `defaultThemeInformation()` in `api/classes/organizr.class.php`, so a new theme also needs an entry there).
   - Scripts: `js/fork/*.js`.
   - `index.php` loads every file in `css/fork/` and `js/fork/` automatically (two one-line hooks marked by the `forkFile` loops), so adding a feature never means editing `index.php` again.
2. **Edit upstream files only to fix real bugs or wire in a feature,** and keep those edits small and self-contained.
3. **Don't rename or move upstream settings keys.** Reorganizing settings screens is fine; the stored config keys stay the same so configs and upstream code keep working.
4. **Fixes that would help everyone** should also be offered upstream as a PR to causefx/Organizr.

## What the fork changes

| Area | Where | Notes |
|---|---|---|
| OIDC sign-in (Entra ID, Authentik, Synology), per-provider groups, error and secret-expiry messages | `api/functions/oidc-functions.php`, `api/functions/auth-functions.php`, `api/v2/routes/sso.php`, `api/config/default.php` | |
| SSO-first login page, local login collapsed, reset/register links | `api/pages/login.php`, `css/organizr.css` | |
| Auth cookie on the parent domain, SSO into Jellyfin/Seerr across subdomains | `api/functions/sso-functions.php`, `js/jellyfin-sso-bridge.js`, `contrib/jellyfin/` | |
| LDAP TLS and user lookup | `api/functions/auth-functions.php` | |
| Update source pointed at this fork; Docker image `joshlove007/organizr` | `api/functions/update-functions.php`, `docker/`, `scripts/` | |
| Repo tooling: CI, owner-approval check, upstream sync, Dependabot, security policy | `.github/`, `SECURITY.md` | |
| Popups stay open when a text selection drag ends outside them | `js/fork/modal-drag-guard.js` | |
| Homepage widgets that can't load show a notice (admins also see the error and where to fix it) instead of sitting empty; the API only sends homepage error details to admins | `js/fork/homepage-widget-errors.js`, `css/fork/homepage-widget-errors.css`, `api/v2/routes/fork-homepage-errors.php`, `api/homepage/unifi.php` (early return on a failed login) | Hooks jQuery's global ajaxError/ajaxSuccess for the widgets' load requests; the route file adds a Slim middleware that rewrites failed `GET /homepage/*` responses for non-admins |
| **Modern** theme, the fork's default (tokens for dark and light, sidebar, settings tabs, cards, forms, tables, popups, login) | `css/themes/Modern.css`, `defaultThemeInformation()` in `api/classes/organizr.class.php`, `'theme'` in `api/config/default.php` | Existing installs keep their theme until it's changed in Customize |
| `html[data-org-style]` tells themes whether the Dark or Light style is active | `js/fork/style-detect.js` | |
| Inter (variable) bundled for the Modern theme; OFL licence alongside | `css/fork/fonts/InterVariable.woff2`, `css/fork/fonts/Inter-LICENSE.txt` | Loaded by `@font-face` in `css/themes/Modern.css` |
| Translatable "Sign in to continue" subtitle under the login logo (shown by the Modern login card, hidden by every other theme) | `logoOrText()` in `api/functions/organizr-functions.php`, `css/fork/login.css`, token in `js/langpack/en[English].json` | |
| Quick switcher: Ctrl+K / Cmd+K or the top-bar search button jumps to any tab or settings page, and (admins) to individual settings by name or help text, opening the right section and highlighting the field | `js/fork/quick-switcher.js`, `css/fork/quick-switcher.css` | Keys typed inside an app's iframe stay in that app, so use the button there |
| Settings split into **Sign-in** (how people sign in to Organizr: passwords/LDAP backends, OIDC providers, login options, auth proxy) and **App SSO** (signing people in to other apps). Config keys unchanged | `getSettingsSignIn()`, `SIGN_IN_SECTIONS` and the `$includeSignIn` flag on `getSettingsMain()`/`getSettingsSSO()` in `api/classes/organizr.class.php`; menu entry in `systemMenuLists()`; `api/pages/settings-settings-signin.php`; `api/v2/routes/fork-settings.php`; `js/fork/settings-signin.js`; pane in `api/pages/settings.php` | Upstream sections named Authentication, Login, Auth Proxy, OIDC Global and OIDC: * are shown on Sign-in |
| **Launcher** homepage item: greeting, app tiles for every tab the user can open (grouped by category) with live status dots from tab pings; shows first by default | `api/homepage/fork-launcher.php`, `js/fork/homepage-launcher.js`, `css/fork/homepage-launcher.css`; `use LauncherHomepageItem;` in `api/classes/organizr.class.php`; defaults in `api/config/default.php` | Homepage items are found by their `*SettingsArray` method, so no other wiring is needed |
| Filter boxes on Tab Editor › Tabs (name, URLs, category), Tab Editor › Homepage Items and Image Manager | `js/fork/list-filters.js`, `css/fork/list-filters.css` | Hooks jQuery's ajaxSuccess for `api/v2/tabs`, `api/v2/settings/homepage` and `api/v2/image`, so the filter is reapplied whenever upstream rebuilds a list; drag reordering is paused while filtering; images are filtered through Isotope |
| Asks before discarding unsaved settings edits: closing the homepage item editor (button or Esc), clicking a settings page link that would reload an edited page, and leaving or reloading Organizr | `js/fork/unsaved-guard.js` | A form counts as edited when it has had real input/change events that no successful save has covered yet (wraps `submitSettingsForm` to match each save request to the form); upstream's Save button isn't used because it also shows for keys like Tab and stays hidden after a failed save |
| Homepage Order shows only the items that are turned on (switch to show all, remembered per browser) and explains faded tiles; items without their own case in `buildHomepageSettings()` (Launcher, newer upstream items) are faded when their `homepage<Name>Enabled` is off | `js/fork/homepage-order.js`, `css/fork/homepage-order.css`; default case of `buildHomepageSettings()` in `api/classes/organizr.class.php` | Hidden items stay in the list so order numbers still work |
