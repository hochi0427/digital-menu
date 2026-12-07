# Din Tai Fung digital menu
Demo URL: https://hochi0427.github.io/digital-menu/#/demo
Admin URL: https://hochi0427.github.io/digital-menu/#/admin
mobile-first Vue 3 + Vite UX prototype based on the supplied Figma screenshot. The menu stays within a centered 402px container on desktop and adapts to smaller phone screens. Only the horizontal category navigation sticks; the header and hero scroll away.

## Run locally

```sh
npm install
npm run dev
```

Open the Local URL printed by Vite. If another server is using the default port, Vite prints the next available port. Refresh an already open local page to see the new interface.

```sh
npm test
npm run build
npm run preview
```

## Deploy to GitHub Pages

Set the repository's **Settings → Pages → Build and deployment → Source** to **GitHub Actions**, then run **Deploy to GitHub Pages** from the **Actions** tab on the default branch. The workflow builds and uploads only `dist` and sets Vite's asset base from the Pages site path.

If Pages already publishes from the `gh-pages` branch, use `npm run deploy`. Its predeploy step builds in GitHub Pages mode with the repository base from `vite.config.js`.

On Pages, open `https://<owner>.github.io/<repository>/#/demo` for the original Din Tai Fung demo. The workspace is at `#/admin`, its full preview is at `#/admin/preview`, and saved local links use `#/menu/local/<id>`. Hash routing lets these URLs open directly and survive refreshes on static hosting. Local development still uses paths such as `/demo` and `/admin`.

To build and preview the Pages variant locally, run `npm run build:pages -- --base /<repository>/` followed by `npm run preview -- --base /<repository>/`. Use `/` as the base when the site is hosted at the domain root.

The Pages site supports JSON import, editing, preview, and browser-local links and QR codes. Connect a Render backend to enable Groq extraction on Pages. Public links for uploaded menus require hosted menu storage.

## Deploy the extraction API to Render

Create a **Node Web Service** from the `main` branch of this repository.

| Render field | Value |
| --- | --- |
| Root Directory | Leave blank to use the repository root |
| Build Command | `npm ci --omit=dev` |
| Start Command | `node server/index.js` |
| Health Check Path | `/health` |
| `GROQ_API_KEY` | Your Groq key, saved in Render's Environment tab |
| `ALLOWED_ORIGIN` | `https://hochi0427.github.io` |
| `NODE_VERSION` | `24.14.0` |

Render supplies `PORT`. The backend binds to `0.0.0.0` on Render and defaults to `127.0.0.1:3001` locally. Enter only the frontend origin for `ALLOWED_ORIGIN`, with no path or trailing slash. CORS controls browser access. A public extraction service does not yet authenticate users.

The public Render API URL is set in `.env.production`. For the `gh-pages` branch deploy, use:

```sh
npm run deploy
```

The GitHub Actions Pages workflow uses the same default URL. Set `VITE_MENU_API_URL` in the shell or as a repository Actions variable if you need to override it for a deployment. Keep the Groq key in Render's server environment.

## Restaurant workspace

- `/demo` and `/` show the original bundled Din Tai Fung menu. Imports and local publishing update only the workspace and saved snapshots. `/admin` is the editor, `/admin/preview` is its interactive preview, and `/menu/local/:id` opens a locally saved snapshot.
- In **Upload**, select or drop PDFs alongside JPG, JPEG, PNG, and WEBP photos, or import a menu JSON. Reorder or remove files before extraction; add more without replacing the existing selection. PDF pages stay in document order. Click a thumbnail to open the rendered page at full size.
- In **Review & Edit**, update the restaurant and its categories and items. The phone preview starts empty and displays imported or extracted menus as you edit. Drafts save to IndexedDB in the current browser. Preview carts, favorites, and text size do not alter customer settings.
- Vision extraction can crop clearly matched food photos from uploaded images and rendered PDF pages. Photos are saved with the draft and appear in the live preview. To correct one, open the dish in **Review & Edit** and use **Change File** or **Remove image**. Text-only pages and dishes without a clear photo match can have empty image slots.
- Search for a default currency by code or name in restaurant details. The dashboard uses USD when the menu has no default currency. Selecting a new currency applies it to all dishes without converting or rounding the stored amounts. Individual currency overrides can be set afterward.
- In **Publish**, generate a browser-local link and PNG QR code for a validated snapshot. Local links and QR codes work in the browser that saved the snapshot.

The version 1 draft has a `restaurant` record (`name`, `coverImage`, `currency`) and ordered `categories` with ordered `items`. Items have an ID, name, description, price, and image, plus optional item currency and dietary information. Extracted draft entries can carry review notes. IDs should be stable and unique within their type. The importer also accepts the original `{ categories, items }` format with an item's `category` linking to its category ID. Missing prices stay unset until entered. Dishes without their own currency inherit the menu default.

### Run Groq Vision extraction locally

1. Install dependencies with `npm install`. Create a root `.env` from `.env.example` if you don't already have one, and set `GROQ_API_KEY` to your Groq key. Do not prefix it with `VITE_` or share the file.
2. Run `npm run dev:api` in one terminal (Express listens on `127.0.0.1:3001`). Run `npm run dev` in another. Vite proxies `/api` to Express.
3. Open `/admin` on the Vite Local URL. Upload up to 30 total pages across PDFs and photos (up to 25 MB per original file), then click **Generate**. PDF.js renders every page on-device; unlock password-protected files before uploading. If a preview fails, retry that page or remove its file. If extraction fails, retry the batch without repeating completed pages. Check the thumbnails and mobile preview before creating a local menu link.

`POST /api/menu/extract` accepts one JSON `text` page or one multipart `image` and returns a queue job ID. The dashboard polls `GET /api/menu/extract/:id` and can cancel with `DELETE`. A repeated `X-Menu-Job-Id` for the same submission does not re-run it. PDF.js reconstructs readable text locally; scans use Vision. The backend allows one Groq call at a time, reserves input plus output against a rolling 8,000-token budget, and also honors Groq’s rate headers and `Retry-After`. A 429 is retried up to three times. Oversized or still-truncated pages are split into smaller sections for review, and completed pages and sections are kept for retry in the current dashboard session. Backend logs include redacted provider errors and token counts.

Run `npm run test:api` for localhost HTTP tests with a test-only SDK fixture. No Groq key is required for those tests.

For token and rate-limit diagnostics, check the terminal running `npm run dev:api`. The `[menu-extraction]` records show prompt lengths (not prompt contents), image count, output budget, reasoning settings, reported token usage, rate-limit headers, and redacted Groq error details. A missing usage count is logged as `null`, not zero.

## Features

- Six alternating sage/white sections, each with six dishes and locally stored images.
- Smooth category navigation with active category tracking during page scrolling.
- Favorites saved to localStorage and a dedicated Favorites view.
- Cart with quantity adjustments, removal, item count, and computed totals. Cart contents also persist locally.
- Demo checkout with Apple Pay, pay at the counter, and credit or debit card choices. No orders are sent or payments collected.
- Responsive horizontal dish cards, two-line descriptions, accessible button labels, reduced motion support, and lazy-loaded dish images.

## Main files

- `src/App.vue`: connects the menu, Favorites, and Cart views; preserves menu scroll position.
- `src/components/`: reusable header, hero, category navigation, dish card, section, and SVG icons.
- `src/views/`: menu, Favorites, and Cart screens.
- `src/composables/useMenu.js`: shared Favorites/cart state and localStorage persistence.
- `src/data/prototype-menu.js`: six displayed categories, dish selections, and sample USD prices for this UX prototype. These prices are not restaurant prices.
- `src/data/menu.js`: original, complete sourced menu data with unavailable prices left null.
- `src/data/menu-assets.json`: original source URLs, image dimensions, and collection metadata.
- `src/assets/main.css`: mobile-first styles matching the supplied layout.
- `src/assets/images/menu/thumbnails/`: optimized 420px JPEG derivatives for the interface; original 2500px PNGs are retained in the parent folder.

The hero uses a placeholder dumpling photograph from [Unsplash](https://images.unsplash.com/photo-1563245372-f21724e3856d). Dish images and descriptions come from [Din Tai Fung's public menu](https://dtf.com/en-us/menu); see [collection documentation](src/assets/images/menu/README.md). The source images differ from the reference screenshot's photos. This prototype has no live payment integration or PWA.
