# Frontend (SvelteKit)

This folder contains the SvelteKit + TypeScript UI for the TiewhyTCS project.

## Available scripts

- `npm run dev` - start the development server.
- `npm run build` - create a production build.
- `npm run preview` - preview the production build.

## Discord bot integration

SvelteKit owns guild bindings, setup tokens, collection authorization, Riot imports, in-house sessions, pending matches, and statistics. The separate `discord-bot/` Gateway service accesses those capabilities through `/api/internal/discord/*`.

Configure `PICKL_INTERNAL_API_SECRET` with the same 32+ character random value on both services. Set `PUBLIC_APP_URL` or `ORIGIN` to the public web origin used for setup and short draft links. The web service retains Discord OAuth and Riot credentials; it does not need the bot token or Discord interaction public key. The Discord application must not have an Interactions Endpoint URL configured.
