import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Config files do NOT get .env/.env.local automatically loaded into
  // process.env the way client code gets import.meta.env populated —
  // that's a separate, later stage of Vite's pipeline. loadEnv() reads
  // the same .env files (VITE_USE_MOCKS=false in .env.local, or the var
  // set inline before the command) explicitly, here, so this config can
  // see it too. Getting this wrong previously meant .env.local disabled
  // MSW (that part *is* wired into client code) but never enabled the
  // proxy below — every /v1/... request hit neither MSW nor a real
  // backend, and Vite's own dev server answered with its SPA index.html
  // fallback instead, breaking every API call silently.
  // Only VITE_USE_MOCKS is ever read below, so this only loads
  // VITE_-prefixed vars (Vite's own default) rather than every var in
  // .env/.env.local — an empty-string prefix would load everything,
  // needlessly broadening what a future edit here (e.g. spreading `env`
  // into `define`) could accidentally expose to the client bundle.
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  // Same gate, same target, for both `vite` (dev) and `vite preview`
  // (used by Playwright, and by anyone manually checking a production
  // build against the real backend) — `server.proxy` and
  // `preview.proxy` are two separate config keys in Vite; `vite preview`
  // does not fall back to `server.proxy`. Missing this meant a
  // VITE_USE_MOCKS=false preview run had no proxy at all: /v1/...
  // requests hit preview's SPA fallback (200 + index.html), response
  // .json() threw, and every caller silently got `undefined` back
  // instead of real data or a clear error.
  const proxy =
    env.VITE_USE_MOCKS === 'false'
      ? {
          // More specific path first — http-proxy-middleware (which this
          // config key maps to) matches contexts in insertion order and
          // uses the first match, so '/v1/admin/customers' must precede
          // the blanket '/v1' rule below or every request would hit
          // identity-auth instead. MA-39's Customer Accounts feature
          // (list/detail/suspend/deactivate/reactivate/bulk-status) is
          // owned by User Service, not Identity & Auth — a different
          // real backend process, port 8002 per that service's own
          // run_local.py — unlike every other /v1/admin/* route (admin
          // auth, admin *staff* user management), which Identity & Auth
          // itself owns.
          '/v1/admin/customers': {
            target: 'http://localhost:8002',
            changeOrigin: true,
          },
          // Admin Inventory Management (MA-151) talks to the Inventory
          // Service (MA-118/MA-119/MA-150), not Identity & Auth either -
          // port 8000 per services/local-dev/docker-compose.yml's own
          // "8000:8000" mapping for the `inventory` container. Must
          // precede the blanket '/v1' rule below for the same
          // insertion-order reason as the '/v1/admin/customers' rule
          // above.
          '/v1/inventory': {
            target: 'http://localhost:8000',
            changeOrigin: true,
          },
          // Admin Catalog Management (MA-157) talks to Catalog Service
          // (MA-156), port 8003 per docker-compose.yml's "8003:8003"
          // mapping. Unlike every other backend above, Catalog's real
          // routes have NO '/v1' prefix at all (confirmed directly from
          // catalog/src/handlers/app.py/products_handler.py/
          // categories_handler.py's include_router() calls - a
          // deliberate MA-156 §6 decision, not an oversight) - `rewrite`
          // strips it back off before forwarding, so this app's client
          // code and MSW mocks can still treat '/v1/...' as the uniform
          // namespace every other endpoint already uses. Must precede
          // the blanket '/v1' rule below for the same insertion-order
          // reason as every other specific rule here. Three separate
          // prefixes, not one broader one, since '/v1/products' and
          // '/v1/categories' don't share a common parent segment with
          // '/v1/admin/products' the way a single '/v1/catalog' prefix
          // would have let this be one rule.
          '/v1/admin/products': {
            target: 'http://localhost:8003',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/v1/, ''),
          },
          '/v1/products': {
            target: 'http://localhost:8003',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/v1/, ''),
          },
          '/v1/categories': {
            target: 'http://localhost:8003',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/v1/, ''),
          },
          // Catalog's public product search (offline sale product picker).
          '/v1/search': {
            target: 'http://localhost:8003',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/v1/, ''),
          },
          // Orders and Transactions: the Order (8009), Wallet (8006) and
          // Payment (8007) services, ports per services/local-dev's
          // docker-compose.yml. Like catalog, their routes have no /v1
          // prefix, so it's stripped here.
          '/v1/admin/orders': {
            target: 'http://localhost:8009',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/v1/, ''),
          },
          '/v1/admin/wallet': {
            target: 'http://localhost:8006',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/v1/, ''),
          },
          '/v1/admin/payments': {
            target: 'http://localhost:8007',
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/v1/, ''),
          },
          '/v1': {
            // Real identity-auth service running via services/local-dev
            // (docker compose up -d), port 8001 per that service's own
            // run_local.py.
            target: 'http://localhost:8001',
            changeOrigin: true,
          },
        }
      : undefined

  return {
    plugins: [react()],
    // Gated on VITE_USE_MOCKS=false, not registered unconditionally —
    // MSW starts with onUnhandledRequest: 'bypass' (main.tsx), so any
    // /v1/... call MSW doesn't have a handler for falls through to the
    // network. An always-on proxy would silently hand that fallthrough
    // to a real backend if one happened to be running (e.g. left up
    // from unrelated local-dev work) instead of failing loudly the way
    // default (mocked) mode did before this existed — that would mask
    // gaps in MSW handler coverage rather than surface them.
    server: { proxy },
    preview: { proxy },
  }
})
