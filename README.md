# DevZhuk frontend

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
