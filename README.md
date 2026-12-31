# Property map finder

Interactive leasing map. Concept demo, not an official property website.

- `property.json`: map outlines, unit numbers, streets, amenities, elevators, fees
- `units.json`: floor plans and starting listings
- `plans/`: floor plan drawings
- `app.css`: brand colors at the top

Static site, no build step.

## Listings refresh

`.github/workflows/refresh.yml` runs `tools/refresh.py` three times a day. It reads unit numbers, prices and move-in dates from the property's public website, rewrites `units.json` and commits it, and Vercel redeploys. If a page fails or the numbers look wrong, it stops and leaves the listings alone. To run it by hand: Actions, Refresh listings, Run workflow.

## 3D version

`/3d/` is the same finder with a 3D map. It uses the shared `app.js`, `app.css`, `property.json` and `plans/`. `3d/world.js` draws the model from `3d/scene.json`, and `3d/units.json` holds that page's listings. The refresh workflow only updates the root `units.json`.
