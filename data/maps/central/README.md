# Central Saint Petersburg map package

- Source: OpenStreetMap contributors, supplied extract assembled via Overpass API on 2027-01-01.
- License: Open Database License (ODbL); attribution: © OpenStreetMap contributors. https://www.openstreetmap.org/copyright
- Projection: simulator local equirectangular approximation, `lat0=59.956294`, `lon0=30.47448`, `metersPerDeg=111320.0`.
- Spatial crop: route № 3 envelope with 750 m context; projected bounds `-11674.2, -1082.8, -5859.9, 5157.0`. Recursive Overpass relation members outside the declared source bbox are excluded by this clip.

## Included layers

- Road surface: buffered OSM `highway` ways, merged and split into 100 × 100 m renderer tiles. Widths are taken from `width` / `lanes` where available; otherwise a documented class-based approximation is used.
- Buildings: OSM building polygons and multipolygon relations; displayed height is approximate (derived from `building:levels` when available and capped by current renderer limits).
- Green areas and tree points: OSM leisure/landuse/natural polygons, natural tree nodes and tree-row ways.
- Rail: OSM tram and rail ways; footways and pedestrian paths are included.
- Water: OSM water polygons and buffered river/canal lines.
- Signals, pedestrian crossings and names: OSM-tagged nodes and named street/place features. Thirty-eight road controllers were modelled from clustered traffic-signal nodes; thirteen crossings with the tram path receive a separate tram-priority phase. Other unmodelled signal locations remain illustrative.
- Bridge deck paths: OSM ways tagged `bridge=*` with mapped layer values.

## Limitations

- The road layer contains 1,142 directed corridors from 931 OSM motor-road ways and 574 near-collinear through links. It models straight-ahead movement only; turning movements are not generated, so cars may leave/re-enter the simulation at unlinked way ends.
- 38 signalised junction controllers were assembled from clustered OSM traffic-signal nodes. They control 117 road approaches. The controller grouping and two road phases are a simulation model, not an export of the city's controller configuration.
- 13 route crossings have a dedicated tram-priority phase. The model uses 12 seconds of tram green and 4 seconds of clearance; these are illustrative parameters because OSM does not provide signal cycle timings.
- 112 OSM crossing nodes are rendered as pedestrian crossings. A walk phase is enabled at 37 controllers with mapped crossing nodes; the pedestrian signal positions are approximated from those nodes.
- Some OSM multipolygon rings may be omitted when member data is incomplete or cannot be joined.
- The map remains in the simulator's existing coordinate system; do not change the global projection without migrating every route.

## Route № 3 source geometry

- Forward relation: `2804937` (Finnish Station → Repin Square), 31 track ways, 20 stop-position nodes.
- Reverse relation: `2804938` (Repin Square → Finnish Station), 32 track ways, 19 stop-position nodes.
- Both track chains were reconstructed from their relation members; each route stop-position node projects directly onto its track chain. `route3_reference.json` preserves the full projected polylines, stop chainages and available platform-node references. It is not loaded by the current engine.
- One Finnish Station platform relation (`16206840`) is referenced by the source relation but is absent from the supplied extract; the stop-position node itself is present.

## Enabling in the simulator

The companion `data/routes/3/` package supplies the route metadata, two-direction line geometry and timetable. The root `data/city.json` in the complete route-3 bundle registers route ID `3` and sets `routeMaps["3"] = "data/maps/central"`; the default route remains `64`. Existing routes continue using `data/map`.
