# Data extension review

This file records intentional omissions, assumptions, and items that need a source check. The immutable `borderline_data.json` base is not modified.

## Country fields

- Population values in `borderline_data.extension.json` are approximate millions, rounded for gameplay. Recheck against a single dated source before a public data release; they are not intended as census-grade figures.
- `Sri Jayawardenepura Kotte` is used as Sri Lanka's legislative/official capital. Colombo remains the principal commercial city and is not substituted as the capital.
- `Yaren` is used for Nauru as the commonly cited de facto seat of government; Nauru has no officially designated capital.
- Flag color strings record dominant colors only. Small emblems, fine details, and secondary shades are intentionally omitted.
- Cyprus is geographically placed in Europe and explicitly lists Asia in `transcontinental` as requested.
- Vatican City remains in the base country list and is overridden to `status: "observer"`; the other 193 countries are assigned `un_member`.

## Languages

Only memberships that match the existing pack's broad official/de facto language convention are added. English additions include the new states where English is official or the established national/de facto language; French, Arabic, Portuguese, Spanish, and Malay additions are limited to the corresponding clear official-language cases.

- No standalone groups are created for Japanese, Greek, Maltese, Dhivehi, Sinhala, Tamil, Malagasy, Seychellois Creole, Fijian, i-Kiribati, Marshallese, Palauan, Samoan, Tongan, Bislama, or other languages that do not reach four eligible countries in this dataset.
- Mauritius is not added to the French group solely because French is widely used; its constitutional official-language position differs from that of the states explicitly added to that group.
- Fiji is included in English based on its official-language status; its indigenous languages are not represented by existing groups.

## Currencies

- Exact currency groups are created only where at least four countries in this dataset share the same currency: AUD (AUS, KIR, NRU, TUV) and XCD (ATG, DMA, GRD, KNA, LCA, VCT). EUR and USD additions are merged into existing groups.
- Other new exact currencies are not promoted to standalone groups because each has fewer than four members in the 194-country pool. These include BHD, JPY, MVR, PHP, SGD, LKR, CVE, KMF, MGA, MUR, STN, SCR, BSD, BBD, CUP, JMD, TTD, FJD, NZD, WST, SBD, TOP, and VUV.
- The broad `dollar` family includes currencies whose English currency names contain “dollar”, including USD users and the listed national dollar currencies. It does not imply a shared currency or peg.

## Organizations

- Explicit requested memberships are applied: Cyprus and Malta in EU; Iceland in NATO; Philippines and Singapore in ASEAN; Bahrain and Comoros in the Arab League; Marshall Islands, Federated States of Micronesia, and Palau in USD.
- The Pacific Islands Forum addition includes the new sovereign members in scope plus Papua New Guinea, which already exists in the base dataset. Territories and associated states outside the 194-country scope are omitted.
- CARICOM includes the in-scope new member states plus existing sovereign members Belize, Guyana, Haiti, and Suriname. Montserrat is a dependency and is deliberately omitted.
- No other organization membership is inferred from geography or political association.

## Quartets

- Curated bucket additions, `fame` scores for all 39 new countries, and the reviewed `avoid` additions are supplied by `quartets_data.patch.json` and merged at runtime.
- The original Quartets data file remains unchanged. Patch IDs are validated against the existing bucket IDs and the expanded country list; all 193 Quartets-playable countries have fame scores.

## Deferred to later build steps

- Fixed/sea connection symmetry, graph zero-neighbor counts, and graph-aware pool validation are deferred to step 2.
- Step 3 generated and validated the complete 194-country shape, vector-flag, and sea-proximity assets.
- Step 4 added complete fame coverage and the curated Quartets extension patch; final viability checks passed against 500 deterministic seeds.
- Step 5 completed the full mode regression, continent data/map checks, info-popup assertions, and PWA asset-cache checks.

## Map assets (step 3)

- The shape builder prefers `world-atlas` 50m geometry and falls back to 10m when a country is missing at 50m. Tuvalu uses the 10m fallback.
- World Atlas omits Saint Vincent and the Grenadines at both bundled scales. `VCT` therefore uses an explicitly tagged, low-detail island-chain approximation in the map asset. Replace it with a vetted coastline source if higher cartographic fidelity is required.
- Fiji and Kiribati use a dedicated Equal Earth Pacific frame (`rotate [-180, 0]`) and are exposed as separate tap targets in Locate rather than being drawn in the main Locate map.
- `build-links.mjs` has been run. It generated 146 unique pairs with minimum vertex-to-vertex great-circle distance at or below 200km. Shared land boundaries are excluded using World Atlas TopoJSON adjacency at both 50m and 10m, in addition to the base land graph and fixed engineered crossings. Point-only contacts are retained as 0km because they do not share a land-boundary arc.
- The distance rule intentionally follows the requested geometric definition: a pair can be included even if a third country's territory lies between the two countries. These are proximity edges, not navigable sea-route calculations.

## Vector flags (step 3)

- All 194 runtime flags are local SVG files at `/flags/{ISO3}.svg`; the manifest contains all 194 paths and no WebP files remain.
- The project-local Lion and Sun SVG remains the Iran flag source. Its 7:4 aspect ratio is preserved in the flag component; SVG map fills scale the vector artwork directly.
- The service-worker cache was versioned to `borderline-shell-v8` so clients fetch and precache the SVG flag set rather than stale raster assets.

## Quartets patch (step 4)

- `quartets_data.patch.json` is an extension layer merged into the existing Quartets pack at runtime. The original `public/assets/aistudio/quartets_data.json` remains unchanged.
- The patch supplies the exact requested fame scores for all 39 added countries. Every Quartets-playable country now has a fame score; Papua New Guinea remains deliberately excluded from Quartets as in the original pack.
- Definite curated additions: Japan to G7; Japan and Australia to the Summer Olympics host bucket; Japan to FIFA World Cup hosts; monarchies include Bahrain, Japan, Tonga, Tuvalu, Australia, New Zealand, Solomon Islands, and the relevant Caribbean Commonwealth realms; left-driving countries are added to `drive_left`; Bahamas to Tropic of Cancer; Australia and Madagascar to Tropic of Capricorn; Kiribati, Maldives, and São Tomé and Príncipe to the equator bucket.
- `euro_non_eu` and `europe_non_eu` explicitly avoid Cyprus and Malta because both use the euro but are EU members. The Africa-specific former-British bucket does not add Australia or New Zealand; they are marked as avoids because their colonial history is outside the bucket's stated African scope.
- Monarchy avoids distinguish island republics from island realms/monarchies. `drive_left` avoids the newly added countries with right-hand traffic. These avoids reduce false-positive groups without changing the intended bucket definitions.
- The World Cup bucket follows its existing men's FIFA World Cup host convention. Japan is added; Australia is not added on the basis of its 2023 FIFA Women's World Cup co-hosting, which is outside that existing convention.
- Derived buckets are not duplicated in the patch. They continue to derive from the expanded country/group data; both `border_count` and `land_neighbors_of_hub` continue to use `countries[].b` only, never fixed or sea links.

## Final regression (step 5)

- Full regression passes for all eight modes against the 194-country pool. Chain, Neighbors, Grow, and Merge with the land-border rule remove zero-degree countries; Locate, Odd One Out, Pairs, and Quartets are not globally filtered by the connection graph. Quartets intentionally excludes Papua New Guinea and selects a 16-country puzzle pool from the larger playable dataset.
- The continent selector and count object derive their visible keys from `data.continents`. Under `merge_into_asia`, Japan, Australia, New Zealand, and all 14 geo-Oceania countries resolve into the Asia pool. Fiji and Kiribati remain selectable in the Pacific inset.
- The Continent rule information popup explicitly explains the Oceania-to-Asia merge. Neighbors help text now refers to the selected connection level; sea-gap help clarifies that distances are geometric proximity, not navigable routes. Game-mode cards now use title plus info popup instead of inline descriptions; currency-family guidance is also in its info popup.
- PWA cache checks verify that the v8 shell precaches `/data/country-shapes.json`, the flag manifest, and every SVG listed in that manifest. Map data remains a single shared fetch (`loadWorldAtlas` coalesces concurrent requests); country flag preloading remains idle-scheduled.
- Final build assets: country shapes JSON 1,126,926 bytes (~1.07 MiB); 194 SVG flags total 1,314,333 bytes (~1.25 MiB); no WebP flags. Production JS 608.33 kB (161.69 kB gzip), CSS 30.58 kB (7.31 kB gzip), HTML 1.46 kB (0.58 kB gzip).
- Final checks: `npm run lint`, all 19 test files / 110 tests, `npm run build`, `git diff --check`, 194/194 shapes, 194/194 flags, no unmatched shape IDs, all 193 Quartets-playable countries have fame, and 146 valid sea links within the configured 200km threshold.
- Remaining non-blocking build warnings: Vite's native config loader flags `__dirname` in `vite.config.ts`; the minified JS chunk exceeds Vite's 500 kB advisory threshold. The build exits successfully.
- No commit or deployment was performed during this staged implementation.
