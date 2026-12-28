# bb-a2ui

bb plugin `a2ui` (package `bb-plugin-a2ui`, not on npm). Agents answer with A2UI surfaces that bb draws in its own look. Made for DoubbleVision, which keeps copies of the files in `spec/`: a change to the format (`spec/`, `contract.ts`) must be announced to the DoubbleVision coordinator before it merges.

GitHub: https://github.com/ai-ecoverse/bb-a2ui. Install: `bb plugin install git:github.com/ai-ecoverse/bb-a2ui`. Needs bb 0.52 or newer.

Checks: `npm run typecheck`, `npm test`. `npm run build` is `bb plugin build .` and needs the bb CLI, so CI does not run it. `dist/` is never committed; bb builds on install.

`@get-bb/plugin-sdk` is pinned to exactly the SDK the latest stable bb ships (0.6.255 for bb 0.52.0). Renovate holds it and hono 5 through `github>ai-ecoverse/.github:bb-plugins`; bump the SDK by hand when a stable bb ships a newer one, and keep `engines.bbPluginSdk` in step.

Release: tag `vX.Y.Z` on a commit that is on `origin/main` and whose `package.json` has that version. Never move or delete a tag; ship a new version. Use `/opt/homebrew/bin/gh` for writes (the `gh` on PATH is a bot variant). There is no marketplace entry.
