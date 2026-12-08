# Surf Run: Art Direction

> **Current direction (supersedes the rest of this document).** The owner
> chose a bright, chunky cartoon look from a reference image, and a game that
> is only the run and its levels. Everything below the line, the realistic
> direction and the flat interface of section 10, is kept for the record and
> is no longer the target.

## Current look
- **Layout:** an open channel of turquoise water between two curling waves,
  seen from behind and above the surfer, with a landmark on the horizon. The
  sim is unchanged: its wall angle is unrolled onto this cross-section with
  arc length kept, so hit widths on screen are the sim's. The right wave is
  the rideable wall; its white crest is the launch lip. The left wave is
  scenery.
- **Style:** saturated colour blocks, rounded friendly shapes, light tops and
  darker bases, white foam around anything in the water. Two to four colours
  per object.
- **Owner's art:** the objects sheet, character sheet and background plate
  are the source of truth. Cut-outs live in `web/public/art/`: coin, gem,
  magnet, rocket board, rock, buoy, crate and shark fin are drawn straight
  from the sheet as upright cut-outs; the board deck is the sheet's board;
  the Sunset Cove horizon is the plate's sky and lighthouse island. The
  surfer is a 3D model coloured and dressed after the character sheet (it
  has to pose and spin). Anything the sheets do not cover is built in code
  in the same style.
- **Readability:** coins are gold and round; hazards are bulky or spiky in
  warm or dark colours and are never gold; power-ups keep one colour and one
  shape each (foil blue, magnet pink-red, boost orange). Hazards are drawn at
  their true hit width; the surfer and pickups are drawn larger than life.
- **Biomes:** the same style in six palettes with their own horizon: sunny
  cove with a lighthouse island, reef atoll, moonlit glowing night, storm,
  arctic fjord, volcano.
- **Interface:** white display type with a dark-blue outline, score top
  left, coins and a round orange pause button top right, glossy orange and
  blue buttons. Screens: menu, levels, settings (sound, touch), pause,
  results.
- **Limit:** the reference is a painted illustration; code-built models
  match its style and composition with simpler shapes.

---

# Superseded: realistic direction

The visual, atmospheric and interface standard for the Unity build (Phases 5
to 7). It defines what "finished" looks like, the order the art passes run in,
and the physical rules every asset, light and effect follows.

**This document replaces decision 4 of the release plan** ("stylized low-poly
with bold colour per biome"). The new direction is grounded realism: real
water optics, real light, real weather. The plan chose low-poly because
realistic water is expensive on phones; section 12 answers that with device
tiers, and section 14 lists what to cut first if the budget does not hold.
Until the Phase 5 performance gate passes on the minimum-spec phone, treat the
High tier as a goal, not a promise.

Numbers marked *(target)* are starting budgets to validate on devices. Numbers
marked *(sim)* come from the simulation and cannot be changed by art.

---

## 1. Vision

**You are inside a real wave.** The camera sits in the barrel behind a surfer,
with a wall of moving water curving overhead, light coming through the lip,
and a foam ball roaring a few metres behind. Every frame should read as a
photograph taken by a water photographer with a wide lens in a housing:
droplets on the glass, sun flaring through the curtain, spray hanging in the
air.

Three pillars, in priority order. When they conflict, the earlier one wins.

1. **Readable at 15 m/s.** The player decides in under a second. Hazards,
   coins and the lip must be identifiable at 60 m, on a phone, in sunlight.
   Realism never hides a rule.
2. **Physically plausible.** Light, water, weather and motion obey real
   behaviour: energy-conserving materials, measured light levels, ballistic
   spray, absorption that removes red first. Nothing glows without a source.
3. **Each biome is a place and a time of day.** Not a recolour. Each has its
   own sun or moon position, air, water chemistry and weather, taken from
   real reference.

What it is not: not photoreal humans, not cinematic at the cost of control,
not a filter over the grey-box. No lens dirt overlays, chromatic aberration
or film grain used as decoration.

---

## 2. Rules the art cannot break

The simulation is frozen in the handoff package and proven by golden replays.
Art is a view of it.

| Rule | Value *(sim)* | What it means for art |
| --- | --- | --- |
| Barrel is a circular arc | radius 3.0 to 4.2 m, trough at 0°, lip at 150° | The rideable wall is exactly this surface. Displacement and normal detail may add up to ±8 cm of visual relief, no more |
| Surfer speed | 10 to 26 m/s | Texture detail must survive motion; avoid high-frequency noise that strobes |
| Sight distance | 150 m; 42 m in Bioluminescent Night | Fog and darkness may not hide a hazard inside this range |
| Hit widths | pickup ±11°, rock and coral ±12°, kelp ±12°, ice ±13°, jet ski and surfer ±12°, vent ±16° | At a 4 m radius, 12° is 0.84 m of wall. A hazard's solid silhouette spans its hit width, within 10%: about 1.7 m across. No decorative overhang that looks solid |
| Air items | reachable only in the air | Float visibly off the face, about 2.2 m toward the tube centre |
| Moving hazards | position from `itemTheta(item, tick)` | Animate the mesh along that path exactly; secondary motion (bobbing, wake) is free |
| Foam ball | `gap` metres behind the surfer | The leading edge of the foam volume sits at exactly `gap`. It may be soft, but its densest front is the rule |
| Close-out | lip shut between `close0` and `close1` | The curtain must visibly seal the lip over that exact span |
| Lightning | `bolt` item | Flash is an effect; a reduced-flash option is mandatory |
| Fixed 60 Hz sim | view interpolates | No effect may depend on frame rate for gameplay meaning |

**Hitbox check:** every hazard prefab ships with a debug overlay drawing its
sim hit width on the wall. An asset passes review only with the overlay on.

---

## 3. Colour and light pipeline

- **Linear colour space**, HDR rendering, URP Forward+.
- **Tonemapping:** URP Neutral for gameplay (holds hue of saturated coins and
  hazards better than ACES, which shifts bright orange toward yellow). ACES is
  allowed for the trailer and store captures only.
- **Exposure is authored, not automatic.** Each biome has a fixed base
  exposure (EV100) with a narrow adaptation range of ±1 stop, so hazards keep
  the same on-screen brightness along a level. Full auto-exposure pumps in a
  barrel and is not used.
- **White balance** is set per biome in Kelvin and never corrected back to
  neutral: a sunset should stay warm.
- **Albedo discipline:** no baked lighting or ambient occlusion in base colour.
  Base colour values stay within 30 to 240 sRGB; foam is the brightest
  natural albedo in the game at about 0.9 linear.
- **Calibration scene:** a neutral 18% grey sphere, a chrome sphere and a
  colour chart placed on the wave at 60° in every biome. Screenshots of it are
  part of each lighting review.

### Physical light references
| Source | Illuminance or luminance | Colour temperature |
| --- | --- | --- |
| Midday sun, clear | about 100,000 lux | 5,500 to 6,000 K |
| Golden hour sun | 10,000 to 30,000 lux | 2,500 to 3,500 K |
| Overcast storm sky | 1,000 to 5,000 lux | 6,500 to 7,500 K |
| Polar low sun on snow | 20,000 to 50,000 lux | 4,500 to 5,500 K sun, 9,000 K+ shade |
| Full moon | 0.1 to 0.3 lux | about 4,100 K (reads blue only because the eye adapts) |
| Molten lava, 1,000 to 1,200 °C | emissive, black-body | 1,300 to 1,500 K |

Unity light intensities are set in physical units (lux for directional,
lumens or nits for local and emissive) and exposure brings them to screen.
Night is lit honestly dark and then exposed up; it is not a blue day.

---

## 4. Water: the hero material

The wave is 70% of every frame. It gets the largest share of time and budget.

### 4.1 Optics (what must be true)
| Property | Value | Visible result |
| --- | --- | --- |
| Index of refraction | 1.333 | Fresnel reflectance about 2% looking straight in, rising to 100% at grazing angles: the wall ahead is see-through, the wall beside the camera is a mirror of the sky |
| Roughness | 0.02 to 0.08, by wind | Glassy at Sunset Cove, wind-chopped in Hurricane Alley |
| Absorption | red is absorbed first, then green; blue last | Thin water at the lip is pale green-gold; thick water at the base is deep blue-green. Drive colour from thickness, never from a flat tint |
| Scattering | forward-scattering, stronger with sediment and plankton | Sun behind the lip makes the crest glow. This backlit translucency is the signature shot of the game |
| Foam | diffuse, albedo about 0.9, no specular highlight | Reads white in any light, picks up sky colour in shade |

### 4.2 Layers of the wave shader (Shader Graph, one master with tier keywords)
1. **Base surface:** the sim's arc mesh. Vertex colour carries thickness
   (0 at the lip, 1 at the trough) and flow direction.
2. **Flow:** two normal-map layers scrolled along flow vectors that run *up*
   the face and over the lip, at speeds tied to the sim's wave speed, blended
   with a half-period offset so the stretch never shows. Water is being drawn
   up the wall; it must look like it.
3. **Thickness colour:** absorption tint from the thickness channel and the
   biome's water profile (section 6).
4. **Subsurface glow:** a transmission term from the sun direction through the
   lip, strongest in the top 40° of the arc, masked by thickness.
5. **Reflection:** sky from the biome's reflection probe; screen-space
   reflections are not used on mobile. The surfer and large hazards get a
   cheap planar blob reflection on the wall.
6. **Refraction:** on High tier, the opaque texture offset by the normal, so
   reef and kelp are seen through the trough water. Lower tiers fall back to
   depth-tinted colour.
7. **Foam:** three sources, all from one flow-mapped foam texture set:
   streaks drawn up the face (wind lines), the lip's falling curtain, and
   turbulent foam near the foam ball that grows as `gap` shrinks.
8. **Caustics:** projected onto the reef, rocks and the surfer's board where
   sunlit water is thin. Animated from a two-layer min-blend of a caustic
   texture; never on foam, never at night.
9. **Wetness on the lens:** see camera, section 9.

### 4.3 The lip, the curtain and the foam ball
- **Lip:** a thin, bright, slightly ragged edge that sheds a curtain of
  droplets. It replaces the web build's orange line as the launch marker, so
  it must remain the single brightest continuous line in frame. A subtle warm
  rim is permitted in every biome to keep it findable.
- **Curtain (close-out):** a falling sheet of water with real thickness and
  refraction, sealing the lip. The inside of the barrel darkens by about one
  stop while sealed.
- **Foam ball:** a volume, not a wall: layered billboard sheets with soft
  particles, a dense leading front at exactly `gap`, mist ahead of it, and
  low-frequency rumble in screen shake as it closes. When it is closer than
  the camera, mist takes over the view; the player should feel swallowed.

### 4.4 Spray and droplets (real ballistics)
- Particles launch with the surfer's velocity plus a normal impulse and fall
  under 9.81 m/s² with air drag. No floating or upward-drifting spray.
- Rail spray comes off the downhill rail while carving; quantity scales with
  carve input and speed. Landing produces a ring; a wipeout produces a
  directional burst along the travel vector.
- Droplets are lit: they pick up the sun as a sparkle on the lit side and
  sky colour on the other. Unlit white dots are not acceptable.
- Wind in Hurricane Alley bends spray by the active gust direction, which is
  also the gust's main visual tell.

---

## 5. Atmosphere

Atmosphere gives depth and scale and is the cheapest realism available.

- **Aerial perspective:** height and distance fog whose colour is sampled from
  the sky at the horizon, not picked by hand. Distant wave wall loses contrast
  and shifts toward sky colour.
- **Volumetric light:** shafts through the lip and curtain, faked on mobile
  with additive cone meshes and a scrolling noise mask aligned to the sun.
  High tier may use a half-resolution raymarch, 8 steps.
- **Sea haze and spray mist** hang in the barrel, thicker near the foam ball.
- **Sky:** a physically based procedural sky per biome with authored cloud
  layers, baked to a cubemap for reflections and ambient. Rebake only when the
  sun moves.
- **Weather is a system, not a decal:** rain, snow and ash are particles that
  collide with the wave surface and leave rings, settle or sizzle. Rain
  darkens and roughens wet surfaces; snow does not stick to moving water.
- **Sight distance is a rule** (section 2). Fog density is tuned against it
  with a marker object at 150 m.

---

## 6. Biome bibles

Each biome gets a one-page bible before production starts: 12 to 20 reference
photographs, a colour script (5 swatches taken from the references), sun or
moon position, and the table row below turned into a lighting scene.

| Biome | Place and time | Key light | Air | Water profile | Signature moment |
| --- | --- | --- | --- | --- | --- |
| Sunset Cove | Tropical point break, 20 minutes before sunset | Sun 6° above horizon, behind and seaward of the lip; 2,800 K; about 15,000 lux | Warm haze, long shafts | Clean, low sediment; thin water goes gold-green, thick goes teal | The whole lip lit from behind like amber glass |
| Coral Shallows | Reef pass, late morning | Sun 55° high, 5,800 K, about 90,000 lux | Clear, hard shadows | Very clear; reef visible through the trough with strong caustics | Looking down through the wall at coral rushing past |
| Bioluminescent Night | New-moon night, warm sea | Starlight and a low moon glow at about 0.1 lux; primary light is the water itself | Still, dark, slight mist | Dark, high plankton; disturbance emits blue-green light (peak near 480 nm) that fades over about 1.5 s | The surfer's wake and rail spray drawing light on a black wave |
| Hurricane Alley | Open ocean under a storm cell, afternoon | Overcast, 3,000 lux, 7,000 K; lightning as millisecond key lights | Driving rain, wind-torn spray, low fast cloud | Grey-green, aerated, rough; heavy foam streaks | A lightning strike freezing every raindrop in the barrel |
| Arctic Fjord | Glacier-fed fjord, low polar sun | Sun 10° high, 5,000 K; strong blue fill from sky and ice | Very clear, cold, light snow | Glacial flour: milky turquoise, more scattering, less clarity | A berg calving, the shockwave visibly travelling up the face |
| Lava Tubes | Volcanic coast at dusk, lava entering the sea | Dim sky plus lava emissive at black-body 1,400 K | Steam, ash, heat shimmer | Dark water over black basalt; orange reflections | Steam vent erupting under the board against glowing rock |

Rules for all biomes:
- One dominant light direction, chosen so the lip is backlit or rim-lit.
- The colour script keeps hazard and coin colours (section 8) out of the
  environment palette. If a biome is orange, its hazards are not.
- Bioluminescence, lava and lightning are the only emissive sources in the
  game world. Coins and power-ups may have a faint emissive lift (section 8).

---

## 7. Characters, boards and props

### 7.1 Surfer
- Realistic proportions, slightly idealised; wetsuit or boardshorts by biome
  (3 mm suit and hood in Arctic Fjord).
- **Skin and wet materials:** wet skin roughness 0.25 to 0.35, wet neoprene
  0.4 with a thin specular water film; hair as cards with wet clumping.
- **Animation is physical:** weight goes over the front foot when dropping,
  the back foot when stalling; the body leans into the wall in proportion to
  carve input and speed. Driven by sim values (`theta` rate, `v`, `carve`),
  layered with inverse kinematics so the feet stay planted on the deck.
- Motion capture or carefully referenced keyframes from real surf footage for:
  ride idle, carve up, carve down, pump, stall, launch, each grab, spin,
  backflip, clean landing, heavy landing, stunned, and one wipeout per cause.
- **Budget** *(target)*: 12,000 triangles, 60 bones, one 2K texture set on
  High; 6,000 triangles and 1K on Low.

### 7.2 Boards
Three real shapes with correct dimensions: longboard about 2.75 m (9'0"),
shortboard about 1.83 m (6'0"), fish about 1.68 m (5'6") with a swallow tail.
Fibreglass with a clear-coat layer, wax texture on the deck (roughness break-up
where feet go), fins that refract. Power-up states are shown by effects around
the board (section 8), not by recolouring it.

### 7.3 Hazards and props
Modelled from reference, built to the hit widths in section 2.
| Object | Real-world basis | Material notes |
| --- | --- | --- |
| Reef rock | Wave-worn basalt or limestone | Wet below the splash line, barnacles, dark band where water recedes |
| Coral head | Brain and staghorn coral, shallow | Subsurface scattering, saturated only where sunlit; breaks the surface with white water around it |
| Kelp | Giant kelp fronds and floats | Translucent amber-green, sways with flow direction |
| Jellyfish | Moon jelly, airborne in spray | Thin-film translucency; emissive only in the night biome |
| Ice chunk | Bergy bit | IOR 1.31, blue where dense, white where aerated, meltwater streaks |
| Jet ski, other surfer | Real craft and rider | Each throws a wake and spray that makes its path readable early |
| Steam vent | Hydrothermal fissure | Bubbling water patch, then a pressurised steam column |
| Iceberg | Glacier terminus | Calving animation timed so the splash lands as the `berg` item is passed |

---

## 8. Gameplay readability layer

Realism makes things blend in; this layer puts them back. It is deliberately
the one non-photographic element, and it is kept small and consistent.

- **Shape language:** collectibles are round, hazards are angular or spiked,
  power-ups are faceted and rotate. Shape must identify the class in
  silhouette alone, with colour removed.
- **Colour-blind-safe coding:** class is never carried by hue alone. Hazards
  get a dark core with a bright rim; collectibles are bright with a dark
  outline of spray; each power-up has a unique icon shape.
- **Hazard rim:** a thin fresnel rim on hazards in a biome-specific contrast
  colour, visible from 60 m. Strength is a single global parameter so it can
  be tuned in beta and raised by an accessibility setting.
- **Ground truth on the water:** hazards disturb the wave: white water around
  rocks and coral, a wake behind moving hazards, a slick around kelp. The
  disturbance spans the hit width.
- **Coin lines** sit on a faint foam trail so the racing line reads as a path.
- **Power-up states on the surfer:** foil lifts the board on a visible strut
  with a clean bow wave; magnet pulls coin streaks toward the board; boost
  adds heat-haze and elongated spray. Stun adds a brief electric crawl.
- **Telegraphs:** gusts show as a visible squall line of spray crossing the
  face before they arrive; lightning is preceded by a sky brightening for
  0.4 s; a berg cracks audibly and visibly before the shockwave.
- **Review test:** a 0.5 s glimpse of any gameplay frame, desaturated and at
  phone size. The reviewer must name every hazard and the safe line.

---

## 9. Camera, lens and post-processing

The camera is a physical object in a water housing.

| Setting | Value | Notes |
| --- | --- | --- |
| Sensor and lens | full-frame equivalent, 16 mm at rest | Field of view widens with speed toward 12 mm equivalent; boost adds a further push |
| Aperture | f/8 equivalent | Everything from 1.5 m to the horizon is sharp. No depth-of-field blur during play |
| Shutter | 1/120 s look | Light motion blur on High tier only, velocity-based, capped at 6 pixels; none on the surfer |
| Follow | trails `theta`, rolls 60% with it | Values from the web build's camera tuning are the starting point |
| Shake | trauma-based, from foam ball proximity, landings, shockwaves | Scaled by an accessibility slider down to zero |
| Lens water | droplets and sheeting on the housing after landings, close foam and rain | Screen-space normal distortion, clears in under 1 s; never over the screen centre third |
| Bloom | threshold above 1.0 scene-referred, intensity 0.15 to 0.3 | Only true highlights bloom: sun glints, lightning, lava, bioluminescence |
| Vignette | at most 0.2, driven up as the foam ball closes | Functional, not decorative |
| Anti-aliasing | MSAA 4x on High, 2x on Mid, FXAA on Low | Temporal anti-aliasing smears spray and is not used |

Menus and results may use depth of field and slower, composed shots of the
same scenes.

---

## 10. Interface design system

The interface is clean, flat and quiet so the world can be rich. It does not
imitate water, glass or wood.

### 10.1 Tokens
| Token | Value | Use |
| --- | --- | --- |
| `ink/900` | `#0B1D2A` | Scrims, panels |
| `ink/700` | `#14324A` | Raised surfaces |
| `foam/000` | `#FFFFFF` | Primary text on dark |
| `foam/200` | `#D8E4EA` | Secondary text |
| `sun/500` | `#FFD166` | Primary action, coins, progress |
| `go/500` | `#4BE0A0` | Safe, success, healthy lead |
| `stop/500` | `#FF4D4D` | Danger, low lead |
| `chain/500` | `#39D5FF` | Combo and trick feedback |
| Power-ups | foil `#2F6BFF`, magnet `#FF2F6B`, boost `#FF9A1F` | Chips and icons, always with an icon shape |

Text on any surface meets a contrast ratio of 4.5:1; HUD text over the world
sits on an `ink/900` plate at 60 to 80% opacity or carries a 1 px dark edge.

- **Type:** one humanist sans family with tabular numerals (for example
  Inter). Scale: 12, 14, 16, 20, 28, 40, 56. Numbers in the HUD are always
  tabular so they do not jitter.
- **Spacing:** 4 px base unit; components use 8, 12, 16, 24.
- **Radius:** 8 for chips, 12 for buttons and cards, full for pills.
- **Touch targets:** at least 48 × 48 dp, 8 dp apart. Nothing interactive in
  the bottom-centre thumb-drag zone during a run.
- **Safe areas:** all HUD respects device insets; test on a notched phone in
  both orientations.

### 10.2 Components
Button (primary, secondary, quiet, disabled), card (level, board), stat row,
chip (power-up, warning), meter (lead over foam, combo timer, level progress),
toast (trick, biome), prompt plate, modal sheet, slider, toggle, tab bar.
Each is built once as a UI Toolkit template with states: default, pressed,
focused, disabled.

### 10.3 Motion
| Kind | Duration | Easing |
| --- | --- | --- |
| Press feedback | 80 ms | ease-out |
| Chip or toast in | 160 ms | ease-out, 8 px rise |
| Screen change | 240 ms | ease-in-out, cross-fade over the live scene |
| Score count-up | 600 ms | ease-out |
A "reduce motion" setting removes rises and count-ups and leaves fades.

### 10.4 HUD layout
Lead-over-foam meter top centre, score under it, coins top right with
power-up and warning chips stacked below, pause top left, tutorial prompt in
the lower third, toasts at 30% height. The centre of the screen stays empty.
Menus are overlaid on a live, slowly moving shot of the current biome.

### 10.5 Iconography
2 px stroke on a 24 px grid, rounded joins, one filled variant for active
states. Every hazard, power-up and trick has an icon used identically in the
HUD, shop, trick book and store screenshots.

### 10.6 Web reference
The web build implements this section and is the reference the UI Toolkit
theme is copied from: tokens and components in `web/ui.css`, markup builders
and the icon set in `web/src/ui.ts`, and a gallery of every token, component
state and icon at `web/ui.html`. Decisions made while building it, which the
Unity theme keeps:

- **Power-up colours never carry text.** White on magnet or boost fails
  4.5:1, so a power-up chip is an `ink/900` plate with a coloured edge and its
  icon in the power-up colour; the label stays `foam/000`.
- **Three chip classes that differ without hue:** state chips are plates with
  an edge, warnings (gust, iceberg, lightning) are solid `sun/500` with dark
  text, danger (stunned) is solid `stop/500` with dark text.
- **Warning chips name the action**, not only the event: the lightning chip
  reads "RIDE HIGH", the iceberg chip "BRACE" with the push direction.
- **The lead meter changes its label and gains an icon** when the lead is
  low, so the state does not rest on green against red.
- **Toasts and the combo timer sit on plates**, because `chain/500` and
  `sun/500` text cannot hold contrast against a bright sky with an edge alone.
- **Stat changes** (board shop) are an arrow, a sign and a number; colour is
  the third cue.
- "Reduce motion" follows the system setting on first launch and is a toggle
  in settings.

Not done in the web reference: the font files are not bundled (it names Inter
and falls back to the system face), and menus drift over the idle level
rather than a composed shot with depth of field (section 9).

---

## 11. Asset standards

| Topic | Standard |
| --- | --- |
| Units | 1 Unity unit = 1 m. Model at real size |
| Workflow | Metallic-roughness PBR. Maps: base colour (sRGB), normal (OpenGL-to-Unity convention checked), mask (metallic R, occlusion G, detail B, smoothness A) |
| Texel density *(target)* | 512 px/m for the surfer and board, 256 px/m for hazards within 5 m of the path, 128 px/m for background |
| Texture sizes *(target)* | 2K maximum on High, 1K on Mid, 512 on Low; ASTC 6×6 for colour, 5×5 for normals |
| Triangles *(target)* | surfer 12k, board 2k, hazard 1.5k to 4k, jet ski 6k, iceberg 15k with two lower levels of detail |
| Levels of detail | 3 per prop; transitions hidden by distance fog; no popping inside 60 m |
| Pivots | on the wave surface at the centre of the hit width, +Y along the surface normal |
| Instancing | GPU instancing on every pooled item; one material per item type |
| Naming | `SR_<Category>_<Name>_<Variant>` for meshes; textures add `_BC`, `_N`, `_M`; biomes use `Cove`, `Coral`, `Night`, `Storm`, `Arctic`, `Lava` |
| Source files | kept in version control with large-file storage; every asset has a reference sheet in its folder |

Pooling stays as the plan requires: zero instantiation or destruction during a
run, including particles.

---

## 12. Device tiers and frame budget

60 frames per second is a release requirement; the budget is 16.6 ms, with
about 4 ms reserved for simulation, input, audio and the operating system.

| Feature | Low (minimum spec) | Mid | High |
| --- | --- | --- | --- |
| Render scale | 0.75 | 0.9 | 1.0 |
| Wave shader | 1 normal layer, depth tint, baked glow | 2 layers, glow, foam | + refraction, caustics, blob reflections |
| Foam ball | 6 sheets | 12 sheets, soft particles | 20 sheets, lit |
| Spray particles on screen | 150 | 400 | 1,000 |
| Weather particles | 200 | 600 | 1,500 with surface rings |
| Light shafts | static cones | animated cones | half-resolution raymarch |
| Shadows | blob under surfer | 1 cascade, 1024 | 2 cascades, 2048, soft |
| Post | tonemap, vignette | + bloom, lens water | + motion blur, MSAA 4x |
| Draw calls *(target)* | under 80 | under 120 | under 180 |
| Texture memory *(target)* | under 250 MB | under 400 MB | under 700 MB |

- Overdraw is the main risk: spray, foam, rain and mist all stack. Target at
  most 2.5 layers of transparent overdraw averaged over the frame, checked
  with the overdraw view in the worst chunk of each biome.
- A 30 fps mode exists as a user setting for battery and heat, per the plan.
- The tier is chosen on first launch by a short benchmark and can be changed
  in settings.

---

## 13. The art passes

Each pass covers the whole game before the next begins, so the game is always
shippable at the quality of the last completed pass. Each ends in a review
against its exit criteria, on a phone, with the hitbox overlay available.

| Pass | Goal | Main work | Exit criteria |
| --- | --- | --- | --- |
| 0. Reference and bibles | Agree what real looks like | Reference boards, colour scripts and lighting targets per biome; one painted key frame per biome | Six key frames approved; every hazard has a reference sheet |
| 1. Blockout and scale | Real size, real camera | Unity grey-box matches the web build; camera and lens settings; calibration scene | Golden replays pass; a real-size surfer and board look right in frame |
| 2. Water look development | Make one wave beautiful | Wave shader layers, lip, curtain, foam ball, spray, in Sunset Cove only | The Sunset Cove key frame is matched in engine on High tier, and the Low tier holds 60 fps on the minimum-spec phone |
| 3. Lighting and atmosphere | Six places, six times of day | Sky, sun, exposure, fog, shafts, reflection probes per biome | Calibration scene screenshots approved for all six; sight distance verified |
| 4. Models and materials | Replace every placeholder | Surfer, boards, hazards, props, backdrop sets | No grey-box mesh remains; all assets pass the hitbox and texel checks |
| 5. Animation | The surfer feels heavy and alive | Ride, tricks, landings, wipeouts; inverse kinematics; moving hazard animation | Every row in the handoff trick list and every wipeout cause has an animation |
| 6. Effects and weather | Things happen in the water | Pickups, power-up states, gusts, lightning, calving, vents, rain, snow, ash, bioluminescence | Every row in the handoff effects list is final; overdraw target met |
| 7. Readability | Make it playable at speed | Hazard rims, water disturbance, telegraphs, colour-blind review | The 0.5 s glimpse test passes for every biome with 5 fresh viewers |
| 8. Interface | One system everywhere | Tokens, components, HUD, menus, shop, trick book, icons, motion | No screen uses an off-system colour, size or component |
| 9. Polish and performance | Hold the frame rate | Tier tuning, levels of detail, memory, load times, heat | 60 fps on all three tiers in the worst chunk of every biome for 10 minutes |
| 10. Marketing capture | Sell it honestly | Trailer shots, store screenshots, icon | Captured in engine from real levels; only exposure and tonemap differ from play |

Passes 2 and 3 are where the look is won or lost; they should take about a
third of the art schedule. Pass 7 is not optional and is not folded into
earlier passes: realism is added first, then readability is restored on top
of it with a fresh eye.

---

## 14. If the budget does not hold

Cut in this order; each step keeps the direction intact.

1. Refraction through the wave (fall back to depth tint).
2. Raymarched light shafts (fall back to cones).
3. Motion blur and MSAA 4x.
4. Caustics on everything except the reef in Coral Shallows.
5. Lit, soft foam-ball sheets (fall back to unlit).
6. Particle counts, down to the Low column for every tier.
7. Render scale, down to 0.75 on Mid.

Never cut: thickness-based water colour, the backlit lip, physically set
light levels, ballistic spray, the readability layer, or 60 fps.

If the Low tier still cannot hold 60 fps on the minimum-spec phone after step
7, the fallback is to raise the minimum spec, not to return to flat shading.
That decision belongs at the Phase 5 gate.

---

## 15. Review checklist (every asset and every scene)

- [ ] Real-world scale; sits correctly on the wave surface
- [ ] Hit width overlay matches the solid silhouette within 10%
- [ ] Albedo in range; no baked light; roughness and metallic plausible
- [ ] Reads in silhouette, desaturated, at phone size, from 60 m
- [ ] Lit only by the biome's real sources; no unexplained glow
- [ ] Wet where it should be wet, with a visible water line
- [ ] Disturbs the water it touches
- [ ] Three levels of detail, no pop inside 60 m
- [ ] Pooled, instanced, one material
- [ ] Within the triangle, texture and overdraw budget for all tiers
- [ ] Flash, shake and motion respect the accessibility settings
- [ ] Reference sheet filed with the asset

---

## 16. Deliverables and ownership

| Deliverable | When | Owner |
| --- | --- | --- |
| Biome bibles and key frames | Pass 0 | Art lead |
| Calibration scene and exposure table | Pass 1 | Technical artist |
| Wave master shader with tier keywords | Pass 2 | Technical artist |
| Lighting scenes and baked skies | Pass 3 | Lighting artist |
| Models, materials, levels of detail | Pass 4 | Contracted art (from Phase 5, per decision 3) |
| Animation set | Pass 5 | Contracted animation |
| Effects library | Pass 6 | Effects artist |
| UI Toolkit theme and component library | Pass 8 | Interface designer |
| Tier benchmark and performance report | Pass 9 | Engineering |

The asset and audio list in `handoff/asset-list.md` is the inventory this
document is applied to. Its last column is filled in as each pass assigns an
owner.
