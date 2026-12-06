<!-- Copyright 2026 HouHackathon-CHP

 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at

     http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License. -->
# License review — 2026-10-30

The repository's original source is Apache-2.0. `LICENSE` contains the full text. Source and configuration files carry SPDX notices where syntax permits; JSON files use a `license` field or are covered by this repository notice.

`npm run check:licenses` reviews every dependency entry in `package-lock.json` (including optional platform packages). The current lockfile reports MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause, or `(MIT OR Apache-2.0)` for `@maplibre/mlt`. These are OSI-approved license options. The script accepts only these exact metadata values and fails on any new/unknown license so it receives manual review. This is a metadata-level check, not a legal opinion or a source-by-source audit of embedded assets.

The portal loads Be Vietnam Pro (SIL OFL 1.1) from Google Fonts, uses original Apache-2.0 branding, Lucide icons (ISC) and MapLibre GL JS (BSD-3-Clause). The report map defaults to OpenStreetMap raster tiles and shows OpenStreetMap credit. Several feature maps load the Positron style from OpenFreeMap. The styles carry OpenMapTiles and OpenStreetMap credits. Tile requests use the provider's service conditions. [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) · [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/) · [OpenFreeMap attribution](https://openfreemap.org/#attribution). Directions use the community demo server `routing.openstreetmap.de` (OSRM, OpenStreetMap data under ODbL). It carries no service commitment for production use, so a deployment that needs guaranteed uptime should self-host OSRM or use a provider with an SLA.

The Compose build uses Node.js 22 and serves the static build with nginx. The pinned Alpine images include separately licensed packages. [Node.js notices](https://github.com/nodejs/node/blob/v22.x/LICENSE) · [nginx license](https://github.com/nginx/nginx/blob/master/LICENSE).
