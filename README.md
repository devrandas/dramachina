# Drax — Short Drama

Drax is a short-drama streaming web application built with Next.js. This repository includes a Cloudflare Workers deployment setup using OpenNext.

## Requirements
- Node.js 20 or newer
- npm
- Cloudflare account for deployment

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Cloudflare preview

```bash
npm install
npm run preview
```

## Deploy to Cloudflare Workers

Authenticate Wrangler first:

```bash
npx wrangler login
```

Then deploy:

```bash
npm run deploy
```

The Worker configuration is in `wrangler.jsonc`. OpenNext generates the `.open-next` output during the build.

## Environment variables

Set variables in Cloudflare Workers settings or with Wrangler secrets/vars as appropriate. `NEXT_PUBLIC_CRYPTO_SECRET` is intentionally blank in `.env.example`; obtain the correct value from the API/provider documentation if the application requires it. Do not invent a provider key or publish private credentials.

The current API base URL is `https://api.sansekai.my.id/api`. Its availability, terms, and permission to use its content have not been independently verified.

## Before production
- Verify the upstream API and content rights.
- Replace or remove `public/qris.jpg` and the donation popup if the QRIS code is not yours.
- Configure any required provider key.
- Run a production build and test all pages, search, playback, and API routes.

## Scripts
- `npm run dev` — local development
- `npm run build` — Next.js build
- `npm run preview` — local Cloudflare preview
- `npm run deploy` — deploy to Cloudflare Workers
- `npm run upload` — upload without deploying
