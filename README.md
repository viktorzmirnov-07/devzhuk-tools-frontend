# DevZhuk Tools

This public React 19 frontend contains Planning Poker, a word and character counter, and a JSON converter. All three tools open from the home page. Planning Poker invites keep the room code in the query string and use `#poker` to open the tool.

Planning Poker supports named games, four preset decks, custom decks, and optional automatic reveal. Only the host can transfer the role. Numeric cards contribute to the displayed average after reveal. Text counting and JSON conversions run in the browser. JSON-to-CSV expects an array of flat objects, and CSV-to-JSON uses the first row for column names and preserves cell values as strings.

## Local development

Start the API using the [API setup](../api/README.md), then run:

```powershell
npm ci
npm start
```

Open `http://localhost:3000`. The Vite dev server proxies `/api` to the ASP.NET API at `http://localhost:5078`. Set `POKER_PROXY_TARGET` if the local API uses a different address. `npm test` runs the frontend tests, and `npm run build` checks TypeScript and writes the production bundle to `build/`. Use the Node version in `.nvmrc`.

## Azure deployment

The Azure DevOps frontend pipeline publishes the Vite build to `devzhuk-tools` on Azure Static Web Apps Free. Store its deployment token in the secret pipeline variable `STATIC_WEB_APP_DEPLOYMENT_TOKEN`. The Azure DNS CNAME for `tools.devzhuk.com` points to the Static Web App hostname. Static Web Apps manages TLS for the custom domain.

The frontend builds against `https://api.devzhuk.com`. Add `https://tools.devzhuk.com` to the API's `Poker__AllowedOrigins` setting. The API runs on App Service and serves the private metrics dashboard at `https://api.devzhuk.com/admin`.
