# DevZhuk Tools

DevZhuk Tools is a browser workspace for team estimation, text analysis, and data conversion. Start a Planning Poker room for your team, or open a text utility and work directly in the browser.

[Open DevZhuk Tools](https://tools.devzhuk.com/) · [Planning Poker API](https://github.com/viktorzmirnov-07/devzhuk-tools-api)

## Explore the tools

| Tool | What it does |
| --- | --- |
| **Planning Poker** | Create a room, invite teammates, and reveal everyone’s story estimates together. |
| **Word count** | Count words, characters, and characters without whitespace as you type. |
| **JSON** | Format, minify, or validate JSON. Convert between JSON, YAML, and CSV. |
| **URL** | Encode and decode URL components. |
| **Base64** | Encode and decode UTF-8 text. |

## Planning Poker

Create a named game, choose one of four preset decks or build your own, and share the invite link. Everyone votes privately until the host reveals the cards. The host can enable automatic reveal and transfer the host role to another player.

![Planning Poker results for a three-player practice room, with the story, deck estimate, and one highlighted outlier](docs/images/planning-poker.png)

The deck estimate is the numeric mean rounded to the nearest card. Exact ties round to the higher card, and non-numeric cards are excluded from the mean. Matching named estimates such as M can also be shown. When more than half the votes match, the other cards are marked **Outlier**. Hover, focus, or tap a vote count to see the players who chose it.

### Play in 3D

Select **Enter 3D** in a room to sit at the interactive table. The toolbar gives you **FPV**, **Your character**, and **Exit 3D**. Change your model, hairstyle, clothing, and accessories in **Your character**. Your browser remembers a separate look for each model, and other players see your selected look. Each player’s first vote in a round triggers a shared cocktail sip.

[Try the two-seat lounge](https://tools.devzhuk.com/#poker-preview) for a practice round with a simulated second player.

![The two-seat 3D poker lounge with the character editor and completed round on screen](docs/images/poker-lounge.png)

Drag to orbit the table, use the arrow keys, or use **Enter fullscreen** beside **Controls**. Knock twice on the window to call the cleaner, toggle the lights by the coffee station, or touch the spider. Keyboard users can reach the room objects with Tab.

For two seats on one computer, create a room in one browser profile and open the invite in a private window or a second profile. Tabs sharing a visitor cookie resume the same seat.

## Text and data utilities

Text counting and conversions run locally in your browser. The JSON converter has resizable input and result editors and a **Copy result** button. JSON to CSV expects an array of flat objects. CSV to JSON uses the first row as column names and preserves cell values as strings.

![JSON Converter with a sample workshop schedule as JSON on the left and its YAML result on the right](docs/images/json-converter.png)

## Run locally

Use the Node.js version from `.nvmrc`. Start the [Planning Poker API](https://github.com/viktorzmirnov-07/devzhuk-tools-api#quick-start-with-sqlite) if you want to try multiplayer. Set `POKER_PROXY_TARGET` if the API uses a port other than `5078`. For example, the API’s SQLite launch profile uses port `5081`.

```powershell
$env:POKER_PROXY_TARGET = 'http://localhost:5081'
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000). The Vite development server proxies `/api` to the API. When you omit `POKER_PROXY_TARGET`, it uses `http://localhost:5078`. The text tools and [two-seat preview](http://localhost:3000/#poker-preview) can run without the API.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the frontend tests. |
| `npm run build` | Check TypeScript and write the production bundle to `build/`. |

To try the two-seat preview from a phone on the same Wi-Fi, start Vite with `npm start -- --host 0.0.0.0` and open the network address it prints with `/#poker-preview` at the end.

## Source layout

- `src/app` contains the Material UI theme, navigation, and Redux Toolkit store for theme, identity, and room state.
- `src/features` contains the individual tools and their tests.
- `src/features/planning-poker` separates the API client, rules, React controls, and Three.js scenes. The 3D modules load when you open the lounge or enter the table.

## Azure deployment

The Azure DevOps frontend pipeline publishes the Vite build to Azure Static Web Apps Free. Store the deployment token in the secret pipeline variable `STATIC_WEB_APP_DEPLOYMENT_TOKEN`. Point the public frontend’s DNS CNAME at the Static Web App hostname and configure the custom domain in Azure Static Web Apps, which handles TLS.

The frontend builds against `https://api.devzhuk.com`. Include `https://tools.devzhuk.com` in the API’s `Poker__AllowedOrigins` setting. See the [API deployment settings](https://github.com/viktorzmirnov-07/devzhuk-tools-api#azure-deployment) for server storage and metrics configuration.
