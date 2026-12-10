# Landmark models

Every place in the app has a custom low-poly 3D model built in `landmarks.js`, rendered in the map's existing three.js scene.

## How it works

- **Size.** `LANDMARK_SCALE = 25`, a constant at the top of `landmarks.js`. Models are authored in "icon units":
  - one unit across is the long side of the standard generic building, and one unit up is its height;
  - both are medians of the OSM building layer, measured at load time: 9.5 m and 4.0 m;
  - so a model one unit long is 25 × 9.5 = 237.5 m long.
  - **Exception:** the National Stadium is built at its real OSM size (238 × 168 m), not scaled by the constant.
- **Placement.**
  - Each model's centre goes on the centroid of its OSM feature, and its rotation matches the long side of the OSM outline (oriented bounding box).
  - The base sits at the highest terrain point under the footprint, using the same elevation data and 1.6× exaggeration as the map. A stone plinth fills the gap down the slope, so nothing floats or sinks.
- **Hidden generic buildings.** Any generic OSM building or tree whose centre falls inside a model's footprint (plus 3 m) is not drawn.
- **Labels.** Each label sits just above the top of its model. Where two models overlap, the label of the one without events is lifted one row (see Overlaps).
- **Performance.**
  - One merged mesh per model, all sharing one vertex-coloured material and one set of primitive templates.
  - Each model also has a simpler LOD mesh without small details (palms, umbrellas, window bands, railings). It shows below camera zoom 2.5, which covers the whole-city view.
- **Interaction.**
  - Clicking a model selects its sidebar entry.
  - Selecting a sidebar entry or pin flies the camera to the model.
  - Models follow the active filter.
  - Pan, rotate, zoom and pinch are unchanged.
- **Data.** `tools/landmarks.py` writes `data/landmarks.json` from the Overture Maps 2026-11-18.0 extract.

## Coordinate sources

The OpenStreetMap download servers (Geofabrik, Overpass) are blocked from this build environment, so OSM data comes from Overture Maps. Two of its themes matter here:

| Overture theme | What it contains | Counts as OSM? |
|---|---|---|
| `building`, `land`, `land_use`, `infrastructure` | Named OSM features | Yes |
| `place` | Places from other providers | No |

A place found only in the `place` theme is treated as **not confirmed**. Its marker stays where it was and its model sits on that marker.

## Places

Legend:
- **Coordinates** are the lat/lon of the model centre.
- **(marker)** means the existing, unconfirmed marker position.
- ⚠ marks a feature I could not verify. That part of the model is a schematic guess.

### OSM-confirmed (21)

| Place | Coordinates | Source | Features modelled | References |
|---|---|---|---|---|
| Lumley Beach | 8.47386, -13.28340 | OSM land "Lumbley Beach" (point inside the beach polygon) | Sand strip along the beach line, palms, two thatched huts plus a flat-roofed modern bar, umbrellas | [Tourism SL – Lumley Beach](https://tourismsierraleone.com/attractions/lumley-beach) (thatched huts being replaced by modern buildings) |
| Freetown Golf Club | 8.462967, -13.277167 | OSM land use "Freetown Golf Club" | Clubhouse, green with flag, bunker, trees. ⚠ Clubhouse form not verified | OSM only |
| National Stadium | 8.479601, -13.249003 | OSM land use "Siaka Stevens Stadium" | Oval concrete bowl at real size and orientation, running track, pitch with markings, cantilever roof over one long stand. ⚠ Which stand is roofed not verified | [Structurae](https://structurae.net/en/structures/siaka-stevens-national-stadium) (cantilever roof), [Wikipedia](https://en.wikipedia.org/wiki/National_Stadium_(Sierra_Leone)) |
| Freetown Amusement Park | 8.486927, -13.232471 | OSM land use "Freetown Amusement Park" | Park with gate, children's carousel, swing frame, trees. ⚠ Ride types not verified | [Wanderlog – Victoria Park](https://wanderlog.com/place/details/10526051/victoria-park) (children's rides) |
| Big Market | 8.489822, -13.23653 | OSM building "Big Market" | Long hall on the OSM outline (⚠ storeys not verified), pitched roof, row of stall openings, painted mural panels. ⚠ Colours not verified | [Street Art Cities](https://streetartcities.com/markers/565fd377-701a-493e-b339-a8c378ce8c3e) (murals on the market), [Tourism SL – markets](https://tourismsierraleone.com/stories/the-best-markets-to-visit-in-sierra-leone/) |
| Attouga Stadium | 8.48575, -13.211059 | OSM land use "Attouga Stadium" (pitch) | Pitch with lines, low stands on both long sides. ⚠ Stand layout not verified | OSM only |
| Leicester Peak | 8.449647, -13.224037 | OSM building "SLBC Leicester Peak Transmitting Station" | Transmitter building on the OSM outline, shortened main mast, second mast, viewing deck. ⚠ Mast heights and colours not verified | [Wikipedia – transmitting station](https://en.wikipedia.org/wiki/Leicester_Peak_transmitting_station) (shortened mast), [Tourism ministry – viewpoint handover](https://tourism.gov.sl/for-the-construction-of-viewpoint-and-other-leisure-facilitiestourism-culture-ministry-sledp-hand-over-leicester-peak-site-to-k5-sl-limited/), [Graphic Online](https://www.graphic.com.gh/features/opinion/ghana-news-sierra-leone-a-destination-awakening-with-soul-sea-and-story.html) (viewing deck almost complete) |
| Tacugama Chimpanzee Sanctuary | 8.419978, -13.206283 | OSM infrastructure (camp site) "Tacugama Chimpanzee Sanctuary" | Thatched roundhouse lodges, treehouse lodge on stilts, forest clearing | [Tacugama eco-lodges](https://www.tacugama.com/ecolodges/booknow/), [Rainbow Tours](https://www.rainbowtours.co.uk/sierra-leone/tacugama-sanctuary/hotels/tacugama-lodge) |
| Radisson Blu Mammy Yoko Hotel & Garden | 8.492249, -13.290077 | OSM building "Radisson Blu Mammy Yoko Hotel" | Five-storey block on the OSM outline (most listings say 5 floors), symmetrical front with a central entrance, garden lawn with palms. ⚠ Facade colour not verified | [Hotels.com](https://au.hotels.com/ho454848/radisson-blu-mammy-yoko-hotel-freetown-freetown-sierra-leone), [Meetings & Conventions](https://www.meetings-conventions.com/Meeting-Event-Venues/Freetown-Sierra-Leone/Convention-Hotel/Radisson-Blu-Mammy-Yoko-Hotel-p7903637) |
| Bintumani Hotel & Car Park | 8.497095, -13.288662 | OSM building "Bintumani Hotel" | Large block on the OSM outline, car park with parked cars. ⚠ Storey count not found. ⚠ Car-park side is schematic | [Booking.com](https://m.booking.com/hotel/sl/bintumani.en-gb.html), [Hotels.com](https://www.hotels.com/ho3787235328/) |
| The Lead Hotel | 8.494695, -13.295243 | OSM building "The Lead Hotel" | Two floors, four buildings, outdoor pool plus children's pool. ⚠ Layout schematic | [Hotels.com](https://uk.hotels.com/ho2837146880/the-lead-hotel-freetown-sierra-leone), [Expedia](https://expedia.com/Freetown-hotels-The-Lead-Hotel.h88629590.Hotel-information) |
| Cotton Tree site | 8.487148, -13.235624 | OSM land "The Cotton Tree" (tree node) | The site as it is today, not the old tree: roundabout, remaining trunk with buttress roots, small surviving leafy part | [Wikipedia – Cotton Tree](https://en.wikipedia.org/wiki/Cotton_Tree_(Sierra_Leone)), [Al Jazeera](https://www.aljazeera.com/news/2023/5/25/storm-fells-symbolic-400-year-old-cotton-tree-in-sierra-leone) |
| State House | 8.486522, -13.234145 | OSM building "State House" | White building on the OSM outline, central tower, Fort Thornton bastion wall with angled bastions and gate. ⚠ Which side the wall faces is schematic | [Wikipedia – State House](https://en.wikipedia.org/wiki/State_House,_Sierra_Leone), [Sierra Leone Heritage – Fort Thornton](https://sierraleoneheritage.org/sites/monuments/fortthornton) |
| Parliament | 8.480576, -13.233011 | OSM building "Parliament" | Brutalist concrete mass with stepped terraces, short dome on top, round Martello tower at the entrance. ⚠ Tower position schematic | [Wikipedia – House of Parliament](https://en.wikipedia.org/wiki/Sierra_Leone_House_of_Parliament), [Tablet – "Al-Aqsa of Africa"](https://www.tabletmag.com/sections/arts-letters/articles/al-aqsa-of-africa) |
| St George's Cathedral | 8.490005, -13.235696 | OSM building "St. George's Cathedral" | Pale-walled nave with pitched roof, squat square tower with corner pinnacles, side windows. ⚠ Which end has the tower not verified | [Lonely Planet](https://www.lonelyplanet.com/sierra-leone/freetown/attractions/st-george-s-cathedral/a/poi-sig/457743/355603) ("squat, solid tower", pale walls), [Wikipedia](https://en.wikipedia.org/wiki/St._George%27s_Cathedral,_Freetown) |
| Freetown Central Mosque | 8.491895, -13.23295 | OSM land use "Free Town Central Mosque" | Prayer hall with drum and central dome, two minarets. ⚠ Minaret count comes from an AI-generated encyclopedia and a visitor guide. ⚠ Colours not verified | [Wikipedia](https://en.wikipedia.org/wiki/Freetown_Central_Mosque), [Trek Zone](https://trek.zone/en/sierra-leone/places/889997/freetown-central-mosque) |
| Fourah Bay College | 8.477687, -13.21982 | OSM building "Fourah Bay College" | Modernist blocks on the OSM outline with vertical sun-shading fins, lawn, on Mount Aureol. ⚠ Fin pattern schematic | [Docomomo Journal article](https://docomomojournal.com/index.php/journal/article/download/573/475), [USL – FBC overview](https://usl.edu.sl/fbc/overview) |
| Queen Elizabeth II Quay | 8.492499, -13.212632 | OSM land use "Queen Elizabeth II Quay" | Quay apron, coloured container stacks, two quay cranes, ship alongside. ⚠ Crane type not verified | [Wikipedia](https://en.wikipedia.org/wiki/Queen_Elizabeth_II_Quay), [Offshore Energy](https://offshore-energy.biz/2018/11/28/sierra-leone-freetown-terminal-ready-for-giants) |
| Kissy Ferry Terminal | 8.485162, -13.202841 | OSM infrastructure (ferry terminal) "Kissi Ferry Terminal" | Waiting hall, ramp/pier, car ferry | [Politico SL](https://politicosl.com/node/9478) (waiting halls), [Logistics Cluster](https://dlca.logcluster.org/node/4387) |
| Aberdeen water-taxi jetty | 8.493154, -13.274061 | OSM infrastructure (pier) "Sea Coach Jetty" | Small terminal, timber jetty, two fast boats. ⚠ Building form not verified | OSM only |
| Banana Islands | 8.1373, -13.1924 | OSM land "Dublin Island" (point on the island, at Dublin village) | Whitewashed St Luke's church (2011), ruined walls of the 1881 church, jetty with the "Welcome to Dublin" banner frame (no text), boats, palms | [Wikipedia – Banana Islands](https://en.wikipedia.org/wiki/Banana_Islands), [Silver Travel Advisor](https://silvertraveladvisor.com/reviews/a-tour-of-dublin-but-not-in-ireland) |
| Freetown International Airport (Lungi) | 8.617809, -13.186813 | OSM building "Freetown International Airport" (Overture 7da921f4-07b6-47f4-a055-c705e6c17ade) | Terminal on its OSM outline, glass walls and white roof, on an apron and grass airfield. ⚠ Control tower, runway strip and parked airliner are illustrative, not placed from data. The map includes the north shore (land, buildings and roads to latitude 8.665), so the model sits on the Lungi peninsula | OSM only |

### Not confirmed in OSM (17): models sit on the markers

| Place | Marker (model centre) | Features modelled | References |
|---|---|---|---|
| HQ Clubhouse | 8.473026, -13.282946 | ⚠ Generic two-level beach lounge (no references found) | None found |
| Chapter One | 8.465661, -13.28044 | The owner's own three.js model (drawn 4× true size at the owner's request; true size ≈56 m frontage, 42 m telecom mast), sea plane left out | Owner's photos |
| Kabbana | 8.47463, -13.28325 (moved) | ⚠ Generic lounge | None found |
| Freetown Aqua Sports Club | 8.49450, -13.29350 | ⚠ Generic clubhouse, slipway, sailing dinghies | None found |
| The Kona | 8.48765, -13.28558 | ⚠ Generic lounge | None found |
| Sugarland Beach | 8.42718, -13.28442 (moved) | ⚠ Generic beach strip with huts and palms | None found |
| The Country Lodge Hotel | 8.45681, -13.25624 | Hilltop hotel with outdoor pool. ⚠ Massing not verified | [Lonely Planet](https://www.lonelyplanet.com/pois/1303323), [Rainbow Tours](https://www.rainbowtours.co.uk/sierra-leone/hotels/country-lodge) |
| The Swiss Hotel | 8.46184, -13.26926 | Mid-rise hotel with the on-site Swiss Cafe awning. ⚠ Storeys not verified. Pool left out because sources conflict | [Hotels.com](https://uk.hotels.com/ho457433/the-swiss-hotel-freetown-sierra-leone), [Booking.com](https://bookitbutton.booking.com/hotel/sl/swiss-spirit-amp-suites-freetown.en-gb.html) |
| The View Hotel, Restaurant & Sky Lounge | 8.49041, -13.23532 | Hotel tower with a top-floor terrace lounge (canopy, glazed bar, railings). ⚠ Storeys not verified | [Wanderlog](https://wanderlog.com/place/details/6262966/the-view-hotel-restaurant--sky-lounge) (top-floor terrace) |
| Hello Sierra Leone Creative Tourism Hub | 8.47999, -13.23619 | ⚠ Generic two-storey building with blank signboard | No source links Hello Sierra Leone to a hub on Pademba Road ([Fambul directory](https://fambul.com/directory/hellosierraleone)) |
| Youyi Building | 8.47606, -13.24806 | Tall office slab of at least 8 floors (ministries are listed on the 8th floor), window bands. ⚠ Exact height and colours not verified | [Wikipedia – Brookfields](https://en.wikipedia.org/wiki/Brookfields), [Govserv listing](https://www.govserv.org/SL/Freetown/103414285943742/Ministry-of-Trade-and-Industry-Sierra-Leone) |
| Cape Sierra Leone Lighthouse | 8.49843, -13.29643 (moved) | Round white tower with three red bands and a red lantern; abandoned | [Lighthouses of Sierra Leone](https://www.ibiblio.org/lighthouse/sle.htm), [Wikipedia list](https://en.wikipedia.org/wiki/List_of_lighthouses_in_Sierra_Leone) |
| The Place Resort | 8.30990, -13.19381 | Chalet rows in a garden, main thatched pavilion, outdoor pool, palms. The resort has 50 chalets; the model shows 10 | [Visit Sierra Leone](https://www.visitsierraleone.org/?p=135157), [Hotels.com](https://sg.hotels.com/ho454073/the-place-resort-at-tokeh-beach-freetown-sierra-leone) |
| Island Resort | 8.39747, -13.26805 | Six huts on a rocky shelf just off the beach, palms | "Formerly Hard Rock, six huts on a rocky shelf off the beach" came from a web search summary whose exact page I couldn't pin down. ⚠ Treat as unverified. See also [Tourism SL – Lakka Beach](https://tourismsierraleone.com/attractions/lakka-beach/) |
| OceanView Country Club & Resort | 8.35000, -13.23450 | ⚠ Generic resort | None found |
| Franco's Resort | 8.34734, -13.23197 | ⚠ Generic resort | None found |
| Kent boat departure | 8.17531, -13.16278 | ⚠ Generic beach with huts and pirogues | None found |

## Needs confirmation

Three markers were moved to the best candidate: Kabbana, Sugarland Beach and the Cape lighthouse. The others are unchanged.

| Place | Best candidate | Source |
|---|---|---|
| HQ Clubhouse | 8.473026, -13.282946 | Overture place "HQ Clubhouse Freetown" (not OSM) at 8.47311, -13.28275, **moved 24 m seaward** at the owner's request ("slightly to the left"), to the middle of the beach strip between Lumley Beach Road and the water |
| Chapter One | 8.465661, -13.28044 | **Placed by the owner**: on the beach between Gigibontà and the golf club (the Overture place "Chapter One SL" at 8.47463, -13.28325 was wrong). Latitude halfway between the two; set 24 m seaward of Lumley Beach Road, midway to the water, and turned (1.833 rad) to face the road |
| Kabbana | 8.47463, -13.28325 | Overture place "Kabbana SL", the same point as Overture's (wrong) Chapter One place. **Moved here** from 8.47410, -13.28300, an earlier approximation of mine |
| Freetown Aqua Sports Club | None | Nothing found anywhere. The current marker is an earlier approximation of mine. Nearest OSM feature is "Hoverport" ferry terminal (8.49404, -13.29297) |
| The Kona | 8.48765, -13.28558 | Overture place "The Kona" |
| Sugarland Beach | 8.42718, -13.28442 | Overture place "Sugarland Beach". **Moved here** from 8.42133, -13.28196 (about 700 m south), whose source I couldn't trace |
| The Country Lodge Hotel | 8.45681, -13.25624 | Overture place |
| The Swiss Hotel | 8.46184, -13.26926 | Overture place |
| The View Hotel | 8.49041, -13.23532 | Overture place |
| Hello Sierra Leone hub | 8.47999, -13.23619 | Overture place "Hello Sierra Leone" (category: fashion store). It shares its exact point with "Cotton Tree Pharmacy", so it is suspect |
| Youyi Building | 8.47606, -13.24806 | Overture place. An unnamed OSM commercial land use lies 32 m away |
| The Place Resort | 8.30990, -13.19381 | Overture place "The Place at Tokeh Beach" |
| Island Resort | 8.39747, -13.26805 | Overture place "Lakka Beach Island Resort" |
| OceanView Country Club & Resort | None at Sussex | The only "Ocean View" hotel found (8.44912, -13.27906) is at Lumley, not Sussex. The current marker is an earlier approximation of mine |
| Franco's Resort | 8.34734, -13.23197 | Overture place "Franco's Beach" |
| Kent boat departure | 8.17531, -13.16278 | OSM "Kent Beach Parking", a car park rather than a jetty |
| Cape Sierra Leone Lighthouse | 8.49843, -13.29643 (**moved here** from 8.4986, -13.2963) | Coordinates from Wikipedia and the Chance Heritage Trust; on land. No OSM lighthouse. Nearby OSM features: a radar tower (8.49799, -13.29630, 68 m away) and "Cape Light House Jetty" (8.49821, -13.29563) |

## Added places

Each has a ⚠ generic 3D model (no references found for the buildings): Gigibontà a beach lounge, The Warehouse a shed-style club, the FCC Building a 15-storey tower (storey count from sources), JMBICC a conference hall. JMBICC sits about 250 m from the airport, so at icon scale its model overlaps the airport model.

| Place | Marker | Source |
|---|---|---|
| Gigibontà | 8.468529, -13.281442 | Overture place (casual eatery) at 8.468661, -13.281044, just inland of Lumley Beach Road; **moved 46 m seaward** at the owner's request ("slightly to the left"), to the middle of the beach strip. Listings put it on Lumley Beach Road, "in the middle of Lumley beach" |
| The Warehouse (by Evoque) | 8.488424, -13.28922 | Overture place "The Warehouse" (dance club), on Lumley Beach Road |
| FCC Building (New City Hall) | 8.49043, -13.235264 | Overture place "Freetown City Council", on Wallace Johnson Street. Its address, 17 Wallace Johnson Street, is also listed for The View Hotel |
| JMBICC Conference Centre | 8.6187, -13.1848 | [jmbicc.com](https://jmbicc.com). At Lungi, next to the airport |

| BBQ Box, Levuma Beach | 8.438326, -13.280923 | OpenStreetMap "Levuma Beach" (from the flyer: "BBQ Box, Levuma Beach"). BBQ Box's exact spot on the beach is not known. ⚠ Generic beach model with a grill |

| Lagoonda & Scarlet Lounge | 8.49609, -13.29426 | Overture places "Lagoonda Complex - Mamba Point Hotel" and "Casino Lagoonda" (within 25 m). A nightlife guide puts Scarlett Lounge inside the Mamba Point Lagoonda resort. ⚠ Generic model |
| LOR Restaurant | 8.449922, -13.279024 | Google Maps pin supplied by the owner ("LOR Restaurant, Goderich Rd"). Model: the owner's own three.js code, drawn 4× true size at the owner's request (true size about 66 m × 20 m, 19 m to the rooftop bar), with its sea plane left out. Turned so the sea side faces the shoreline (≈50 m west of the pin) and the frontage faces the Peninsular Highway; the angle (1.533 rad) is fitted from the coastline in the elevation data. Glass railings show solid, because the map uses one material per model |

### Not placed: location not found

| Place | What I found |
|---|---|
| Wan Wan Wan | 79 Rue de la Paix, IMATT, off Samsumana Drive (Fambul, Wanderlog). No coordinates, and the street isn't in the map data |
| Gigi Bonta Beach Bar | The only point found (8.487257, -13.229411) is in central Freetown, not on a beach |
| Lyly's | Only "Lily's Sierra" found, at two points on Lumley Beach Road: 8.47352, -13.2828 and 8.479356, -13.284922 |
| Things & Somethings (T&S) | Listed at 11 Sir Samuel Lewis Road, Aberdeen. That road runs about 2 km, and where number 11 is isn't known |
| Soundwave Garden, Juba Hill | Not found. SoundWave Creative lists a studio space in Juba Hill, with no address |
| Murray Town Field | Not found. Possibly Monjasa Park in Murray Town; its location wasn't found either |

## Overlaps

At LANDMARK_SCALE 25, 18 pairs of models overlap. Every model stays at its true position, and in each pair the icon of the place without events is lifted one row:

- Lumley Beach / HQ Clubhouse
- Lumley Beach / Kabbana
- Freetown Amusement Park / Cotton Tree site
- Freetown Amusement Park / State House
- Big Market / The View Hotel, Restaurant & Sky Lounge
- Big Market / Cotton Tree site
- Big Market / St George's Cathedral
- HQ Clubhouse / Kabbana
- The Lead Hotel / Freetown Aqua Sports Club
- The View Hotel, Restaurant & Sky Lounge / St George's Cathedral
- The View Hotel, Restaurant & Sky Lounge / Freetown Central Mosque
- Hello Sierra Leone Creative Tourism Hub / Parliament
- Cotton Tree site / State House
- Cotton Tree site / St George's Cathedral
- OceanView Country Club & Resort / Franco's Resort

(At scale 10 seven pairs overlapped; at scale 5 only Lumley Beach / Kabbana.)

## Changed for today's state

- **Cotton Tree.** The tree fell on 24 May 2023. The model shows the remaining trunk and the surviving leafy part, not the full tree.
- **Cape lighthouse.** It is reported abandoned with its optic removed. The model shows the striped tower and red lantern only, with no light.

### Things & Somethings (T&S)

| Place | Position | Source |
|---|---|---|
| Things & Somethings | 8.48581, -13.26867 | **Placed by the owner**: Google Maps link (plus code FPPJ+8GG, Aberdeen Road). ⚠ Generic 3D model: a two-storey street-front building with an awning; no references for the real building |

Britimann Straw Bar is at the Bintumani Hotel (owner), so Daytoxx uses the Bintumani pin.

### Owner-supplied models: State House, St George's Cathedral, National Stadium, Radisson Blu, The Lead Hotel

These five use the owner's procedural models (`tools/waka_models.py`, kept unchanged), which are built in metres on
their OpenStreetMap outlines. `python3 tools/bake_models.py` (needs `trimesh shapely mapbox-earcut scipy`) turns them into
`models3d.js`, shifting each from its OSM centre to the place's map position (all shifts under 10 m) and flagging pieces
under 4 m as details for the far-away view. They are drawn with no extra turn. The stadium is at true size; the others are
enlarged to about the footprint of the models they replaced (State House ×3.5, Cathedral ×5, Radisson ×2.5, Lead ×3),
set in `SIZE` in `landmarks.js`. The older hand-made models stay in `landmarks.js` as a fallback if `models3d.js` is missing.

### No overlaps, and bases that blend in

- **No two models overlap.** After building, `landmarks.js` checks every pair of model footprints. Overlapping models are
  shrunk round their own centre until they are clear, then each is grown back as far as it goes without touching a
  neighbour. Generic models shrink first (down to 15 %); owner-sized and true-size models only shrink when two of them
  meet (down to 30 %). `Landmarks.build(...).shrunk` lists what was shrunk. The central Freetown cluster (Cathedral, Big
  Market, FCC Building, Cotton Tree, State House) and the Aberdeen headland are where most shrinking happens.
- **The View Hotel has no model of its own**: its pin is 6 m from the FCC Building and both give 17 Wallace Johnson Street,
  so the two cannot be separated. It keeps its pin and events (`SHARED` in `landmarks.js`).
- **Bases**: the old rectangular stone plinth is replaced by a rounded pad in the colour of the ground under it, with a
  sloped edge down to the terrain; flat ground plates inside the generic models have rounded corners.

### Ballanta Academy, Limkokwing University

| Place | Position | Source |
|---|---|---|
| Ballanta Academy of Music & Performing Arts | 8.485718, -13.237112 | Overture Maps place. ⚠ Generic model (school building with a covered stage) |
| Limkokwing University | 8.451384, -13.238846 | Overture Maps place; the flyer gives 51 Regent Road, Hill Station. ⚠ Generic model (campus block) |
| Orange Digital Center | 8.44871, -13.23561 | **Placed by the owner**: Google Maps link (plus code CQX7+FQJ, "Orange Head Office", Hill Station); the Overture place "Orange Sierra Leone HQ" is 20 m away. ⚠ Generic model (office block with an orange band) |
| Chicken Town, Aberdeen | 8.48429, -13.28766 | ⚠ **Approximate, from the owner's description**: on the beach between Kabbana and The Warehouse, closer to The Warehouse (placed 70% of the way, on the sand strip about 25 m seaward). Generic model (beachfront fast-food restaurant) |
| Hotel Cabenda | 8.48176, -13.26238 | Overture Maps place "Hotel Cabenda" (venue of the Ibiza Pool Party flyer, which says "Cabenda Hotel"). ⚠ Generic model (hotel block with a pool) |
| Mango Peak | 8.461569, -13.254278 | Overture Maps place "Mango Peak" (flyer: Mango Peak, Hill Station). ⚠ Generic model (hillside restaurant with a terrace) |
| Sports Zone SL | 8.47651, -13.284138 | Overture Maps place "Sports Zone SL" (flyer: Sports Zone). ⚠ Generic model (sports centre with a pitch) |
| Lacs Villa | 8.469596, -13.249589 | Overture Maps place "Lacs Villa" (venue of the Gite E' Noppi exhibition). ⚠ Generic model (villa in a walled garden) |
| DeCode Lounge | 8.473699, -13.282839 | Overture Maps place "DeCode Lounge" (flyer: DeCode Beach Front). ⚠ Generic model (beach lounge) |
