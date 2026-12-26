# Kitchen Inventory

A React and TypeScript kitchen inventory app with Supabase Authentication and PostgreSQL, deployed as a static site with GitHub Pages.

## Local development

1. Install the dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to your Supabase project's URL and publishable key.
3. Start the development server with `npm run dev`.

Never put a Supabase secret or service-role key in frontend environment variables.

## Build

- `npm run build` — type-check and build the static site into `dist/`.
- `npm run preview` — serve the production build locally.

GitHub Actions builds and deploys the site. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as repository Actions variables.
