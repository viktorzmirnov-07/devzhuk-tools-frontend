# DevZhuk frontend

## Planning poker

First-time visitors enter a display name, which is remembered in the browser. Create a room and share its invite link or room code. Players can change or deselect their card until the host reveals the estimates. The host can edit the story and start the next round.

Run the [ASP.NET API](../api/README.md) and the frontend in separate terminals. The Vite dev server proxies poker requests to port 5078. To try multiplayer locally, open the invite link in a private window or another browser profile and enter a second name. For other devices on your local network, run `npm start -- --host 0.0.0.0` and open the frontend using your machine's LAN address.

In production, route `/api/poker` to the API on the same origin, or set `VITE_POKER_API_URL` to the API origin at build time and set `Poker__AllowedOrigin` to the frontend origin on the API.

React 19.3.1, TypeScript, and Vite. Requires Node.js 22.22.2+, 24.15.0+, or 26+ (supported even-numbered releases recommended).

## Local development

```powershell
npm ci
npm start
```

Open http://localhost:3000. `npm run build` checks TypeScript and writes production assets to `build/`. `npm test` runs the Vitest tests; `npm run test:watch` watches for changes.

On this workstation, Node LTS is installed alongside the repositories. Before running npm in a new PowerShell session:

```powershell
$env:PATH = 'D:\Projects\devzhuk\.node\node-v26.13.1-win-x64;' + $env:PATH
```

The Azure pipeline YAML files were intentionally left unchanged. Their Node selection may need a separate update before running these upgraded build tools in CI.
