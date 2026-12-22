# Cinema frontend on Vercel

Deploy the repository with Vercel Root Directory set to `apps/web` and Node 22.x.
The committed `apps/web/vercel.json` selects Vite, builds to `dist`, and sets the
public API base to `/api/v1` during the Vercel build. API requests are proxied to
the hosted Core; other application paths fall back to `index.html` for React
Router. Existing static assets retain their normal filesystem routes.

The build also sets `VITE_CORE_WS_URL` to the public Core WebSocket base on
Render. Seat updates connect directly there because the static Vercel external
rewrite returned 404 for WebSocket upgrades. HTTP requests continue to use the
same-origin proxy. Core validates the frontend's Origin on WebSocket upgrades.

The current production URL is https://absolutecinema-iota.vercel.app.
Core must include this origin in `CORS_ORIGIN` and use it for `APP_BASE_URL`.
Notification must include it in `NOTIFICATION_LINK_ORIGINS`. Keep
`COOKIE_SECURE=true`; the same-origin API proxy permits the existing Strict,
HttpOnly refresh cookie without changing its protection.

Do not add Payment keys, Notification keys, database credentials or Gmail tokens
to Vercel frontend variables. The API base is public configuration.

For a manual static upload, build from the repository root with
`VITE_CORE_API_URL=/api/v1 VITE_CORE_WS_URL=wss://absolutecinema-core.onrender.com/api/v1 npm run build -w apps/web`
(PowerShell: set the two `$env:VITE_CORE_*` variables before running npm).
Upload only the contents of
`apps/web/dist`, together with a `vercel.json` containing the same `rewrites`.
Omit `framework`, `buildCommand` and `outputDirectory` in that static-upload copy,
because those files have already been built. Upload into the existing Vercel
project to retain the production domain. Static uploads do not follow Git pushes;
connect the project to GitHub separately to enable deployments from a branch.

Verify deep links, API JSON, login/refresh/logout, and the seat-update WebSocket
after deployment. Deploying frontend files does not seed or reset any database.

## Content Security Policy

Vercel sends the frontend policy from `apps/web/vercel.json`. When changing the
Core WebSocket host, update both `VITE_CORE_WS_URL` and the policy's `connect-src`.
The SPA loads its own JavaScript and fonts. It allows HTTPS poster images,
browser-generated image previews, inline component styles, and trailer frames
from YouTube's privacy-enhanced host. Docker Compose serves the equivalent
frontend policy from `infrastructure/web/nginx.conf` with local WebSocket origins.

The Express services apply a restrictive policy to JSON responses and a
separate policy at `/api-docs` for self-hosted Swagger UI assets and its inline
styles.
