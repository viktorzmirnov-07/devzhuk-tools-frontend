# DevZhuk Tools

The React and TypeScript frontend includes Planning Poker, a word and character counter, and JSON, URL, and Base64 converters. Each tool opens from the home page. Planning Poker invites keep the room code in the query string and use `#poker` to open the tool.

Planning Poker supports named games, four preset decks, custom decks, and optional automatic reveal. Only the host can transfer the role. Text counting and JSON conversions run in the browser. JSON-to-CSV expects an array of flat objects, and CSV-to-JSON uses the first row for column names and preserves cell values as strings.

The Redux Toolkit store keeps the theme, player identity and current room snapshot in sync across views. The navigation and Material UI theme live in `src/app`. Each tool lives in `src/features` with its tests. Planning Poker separates its API, game rules, React controls and Three.js scenes. The 3D modules load when a player opens the lounge or the interactive table.

## Local development

Start the API using the [API setup](../api/README.md), then run:

```powershell
npm ci
npm start
```

Open `http://localhost:3000`. The Vite dev server proxies `/api` to the ASP.NET API at `http://localhost:5078`. Set `POKER_PROXY_TARGET` if the local API uses a different address. `npm test` runs the frontend tests, and `npm run build` checks TypeScript and writes the production bundle to `build/`. Use the Node version in `.nvmrc`.

### Multiplayer characters

Open a room at `/#poker` and choose **Enter 3D**. The room toolbar gives you direct access to **FPV**, **Your character**, and **Exit 3D**. Choose **Your character** (the person icon on phones) to change your appearance for everyone in the room. The browser remembers your look for future games. Each player's first vote in a round triggers a shared cocktail sip. Changing or clearing that vote preserves the gesture history.

Use **Enter fullscreen** beside **Controls** to expand the room. In orbit view, drag down to lower the camera or up to raise it. Use **Exit fullscreen** or press **Escape** to return.

Knock twice on the window to call the window cleaner. The switch by the coffee station controls the lights for everyone. Touch the spider in the upper corner of the coffee wall to make it jump toward your character. In FPV it jumps toward your screen. Keyboard users can reach these objects with Tab.

After reveal, the scoreboard shows the numeric mean rounded to the nearest card in the room’s deck. An exact tie rounds to the higher card. Non-numeric cards do not contribute to the mean. A matching named estimate such as M can also be shown. Hover, focus or tap a vote count above the scene to see the players who chose it.

When more than half the submitted votes match, each player who chose a different card gets a gold, double-bordered card and a gold nameplate marked **Outlier**.

For two seats on one computer, create the room in a regular window and open its invite link in a private window or a second browser profile. Tabs sharing a visitor cookie resume the same seat.

### Two-seat poker lounge preview

Open `http://localhost:3000/#poker-preview` or follow **Try the two-seat 3D preview** in the poker lobby. The preview runs in the browser with a simulated second player. In **Your character**, choose Woman or Man, then select clothing, a hairstyle, colors, headwear and glasses. The men's wardrobe also includes facial hair. The portrait shows each change and the browser remembers a separate look for each character. The same editor is available in multiplayer, where other players see your selected look. Your first vote each round triggers the cocktail sip.

To try it on a phone connected to the same Wi-Fi, start Vite with `npm start -- --host 0.0.0.0` and open the network address it prints with `/#poker-preview` at the end.

## Azure deployment

The Azure DevOps frontend pipeline publishes the Vite build to `devzhuk-tools` on Azure Static Web Apps Free. Store its deployment token in the secret pipeline variable `STATIC_WEB_APP_DEPLOYMENT_TOKEN`. The Azure DNS CNAME for `tools.devzhuk.com` points to the Static Web App hostname. Static Web Apps manages TLS for the custom domain.

The frontend builds against `https://api.devzhuk.com`. Add `https://tools.devzhuk.com` to the API's `Poker__AllowedOrigins` setting. The API runs on App Service and serves the private metrics dashboard at `https://api.devzhuk.com/admin`.
