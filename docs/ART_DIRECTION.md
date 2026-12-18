# Surf Run: Art Direction

The visual, atmospheric and interface standard for the Unity build (Phases 5
to 7). It defines what "finished" looks like, the order the art passes run in,
and the rules every asset, light and effect follows.

**Direction (owner decision, 18 Dec 2026): kid-friendly, cartoony 3D with an
easy-going flow.** This returns to the spirit of decision 4 of the release
plan ("stylized low-poly with bold colour per biome") and replaces the
grounded-realism direction written earlier. Bright, rounded, toy-like shapes,
soft shading, cheerful colour, gentle motion and slapstick instead of danger.

Numbers marked *(target)* are starting budgets to validate on devices. Numbers
marked *(sim)* come from the simulation and cannot be changed by art.

---

## 1. Vision

**A sunny ride through a toy-box ocean.** The camera sits in the barrel behind
a cheerful cartoon surfer, with a smooth, glossy wave curling overhead like a
candy-coloured tunnel, sparkles on the water and a fluffy foam ball tumbling
behind. Every frame should look like a still from a bright animated family
film: clean shapes, happy colour, soft light, and something fun happening.

Three pillars, in priority order. When they conflict, the earlier one wins.

1. **Readable at a glance.** A 6-year-old must tell good from bad in under a
   second, on a phone, in sunlight, with the sound off. Coins look like
   treats, hazards look like "bonk!", and the lip is always easy to find.
   Style never hides a rule.
2. **Friendly and easy-going.** Rounded shapes, smooth flowing motion, calm
   camera, warm colour. Nothing scary, nothing cruel: hazards are silly
   obstacles, wipeouts are splashy slapstick and the surfer always pops back
   up smiling.
3. **Each biome is a different playground.** Its own palette, sky, weather and
   personality, not just a recolour: a golden beach party, a rainbow reef, a
   glow-in-the-dark night, a wild-but-goofy storm, a snowy fjord, a bubbly
   volcano.

What it is not: not realistic, not gritty, not dark or threatening, not busy.
No blood, injury, real weapons or jump-scares. No film grain, lens dirt or
chromatic aberration.

---

## 2. Rules the art cannot break

The simulation is frozen in the handoff package and proven by golden replays.
Art is a view of it.

| Rule | Value *(sim)* | What it means for art |
| --- | --- | --- |
| Barrel is a circular arc | radius 3.0 to 4.2 m, trough at 0°, lip at 150° | The rideable wall is exactly this surface. Cartoon wobble and ripples may add up to ±8 cm of visual relief, no more |
| Surfer speed | 10 to 26 m/s | Keep textures simple and low-frequency so they never strobe at speed |
| Sight distance | 150 m; 42 m in Bioluminescent Night | Fog and darkness may not hide a hazard inside this range |
| Hit widths | pickup ±11°, rock and coral ±12°, kelp ±12°, ice ±13°, jet ski and surfer ±12°, vent ±16° | At a 4 m radius, 12° is 0.84 m of wall. A hazard's solid silhouette spans its hit width, within 10%: about 1.7 m across. Cartoon exaggeration may not make an object look bigger or smaller than its hit width |
| Air items | reachable only in the air | Float visibly off the face, about 2.2 m toward the tube centre |
| Moving hazards | position from `itemTheta(item, tick)` | Animate the mesh along that path exactly; bobbing, waving and squash are free |
| Foam ball | `gap` metres behind the surfer | The front of the foam ball sits at exactly `gap` |
| Close-out | lip shut between `close0` and `close1` | The curtain must visibly seal the lip over that exact span |
| Lightning | `bolt` item | Flash is an effect; it is soft by default and a reduced-flash option is mandatory |
| Fixed 60 Hz sim | view interpolates | No effect may depend on frame rate for gameplay meaning |

**Hitbox check:** every hazard prefab ships with a debug overlay drawing its
sim hit width on the wall. An asset passes review only with the overlay on.

---

## 3. Look and shading

- **Rendering:** URP Forward, linear colour space, HDR off on Low and Mid.
  The look should hold up without expensive effects; that is the point of the
  style.
- **Shading model:** a stylised toon shader with a soft two- or three-step
  light ramp (not hard cel bands), a gentle colour-tinted shadow (shadows go
  cool and saturated, never grey or black), and a soft rim light that wraps
  silhouettes. One master "Toon Lit" Shader Graph with tier keywords is used
  for characters, props and hazards.
- **Outlines:** a thin, dark, colour-tinted outline (inverted hull or screen
  edge) on characters, hazards, coins and power-ups only, never on the wave or
  the sky. It is the main readability tool. Width is one global parameter.
- **Shapes:** rounded, chunky, slightly oversized silhouettes with bevelled
  edges. Avoid thin, spiky or noisy detail. Big, simple forms read on a phone.
- **Textures:** mostly flat colour and gentle gradients, painted highlights
  where needed, small hand-painted detail. No photographic textures.
- **Light:** one warm key light per biome and a coloured sky fill. Light
  values are authored for looks, not measured; exposure is fixed per biome.
- **Tonemapping:** Neutral or none. Colours must stay as bright and pure on
  screen as they are on the palette sheet.
- **Calibration scene:** a white sphere, a mid-grey sphere and the gameplay
  colour chips placed on the wave at 60° in every biome, captured for each
  lighting review to check that gameplay colours stay pure.

---

## 4. Water: the hero material

The wave is 70% of every frame. It gets the largest share of time and budget.
It should look like water from an animated film: glossy, smooth and alive.

### 4.1 What the water looks like
| Property | Look |
| --- | --- |
| Colour | A clean vertical gradient: light, bright colour near the lip (mint, aqua or gold by biome) to a deep saturated colour at the base. Driven by the sim mesh's thickness channel |
| Surface | Smooth and glossy, with a soft specular sheen and a few big, simple highlight streaks |
| Flow | Stylised flow lines and small white "speed streaks" running up the face and over the lip, scrolled at a speed tied to the sim's wave speed |
| Translucency | A soft glow just under the lip, where the sun "shines through", as a painted gradient, not a physical calculation |
| Foam | Crisp white cartoon shapes: scalloped edges, round bubbles and puffy clumps, with a faint blue shadow |
| Sparkles | Small star-shaped glints that twinkle on the sunny side of the wave |

### 4.2 Wave shader layers (one Shader Graph master with tier keywords)
1. **Base surface:** the sim's arc mesh. Vertex colour carries thickness
   (0 at the lip, 1 at the trough) and flow direction.
2. **Gradient colour** from the thickness channel and the biome palette.
3. **Flow lines:** one (Low) or two (Mid and High) scrolling stylised line
   textures along the flow, blended with a half-period offset.
4. **Lip glow:** a painted band of brighter colour along the top 40° of the
   arc.
5. **Toon specular:** a soft-edged highlight band from the key light.
6. **Foam:** cartoon foam shapes along the lip, around hazards and near the
   foam ball, growing as `gap` shrinks.
7. **Sparkles:** screen-aligned star glints on High and Mid.
8. **Reef or floor detail** seen through the base water: a simple scrolling
   painted texture (Coral Shallows reef, Lava Tubes black sand). No refraction
   is needed.

### 4.3 The lip, the curtain and the foam ball
- **Lip:** a thick, rounded, bright white-and-aqua curl with a soft scalloped
  edge and small droplets popping off it. It is the launch marker, so it is
  always the brightest continuous line in frame.
- **Curtain (close-out):** a smooth, glossy sheet of water pours over and
  seals the lip; the barrel inside dims slightly and gains a blue tint.
- **Foam ball:** a big, fluffy, tumbling cloud of cartoon whitewater, like a
  rolling wall of soap suds with bubbles popping off, its front at exactly
  `gap`. Funny and lively, not threatening. When it catches the camera, the
  screen fills with bubbles.

### 4.4 Spray and splashes
- Spray is made of chunky, rounded droplets and splash shapes with a slight
  squash and stretch. They arc and fall back down (gravity 9.81 m/s²), never
  drifting upward.
- Rail spray comes off the board in a playful fan while carving; landings
  make a round "splash crown"; wipeouts make a big comic splash with bubbles.

---

## 5. Atmosphere

- **Soft distance fade** toward the sky colour so the far wave is lighter and
  calmer. Tuned against a marker object at 150 m (42 m at night).
- **Light rays:** simple soft additive cones through the lip on Mid and High.
- **Sky:** a painted gradient sky with chunky stylised clouds per biome, baked
  to a cubemap for reflections and ambient.
- **Weather is friendly and readable:** rain is short bright streaks, snow is
  big soft flakes, ash is drifting dark flecks with orange sparks, and the
  night glow is twinkling plankton. Weather never covers a hazard.

---

## 6. Biome guides

Each biome gets a one-page guide before production starts: a mood board, a
colour script (5 environment swatches), the key light colour and direction,
and one painted key frame.

| Biome | Personality | Key light | Palette | Water | Signature moment |
| --- | --- | --- | --- | --- | --- |
| Sunset Cove | Golden beach party | Low warm sun behind the lip | Peach, gold, coral pink, turquoise | Aqua lip to deep teal | The lip glowing gold like a curl of honey |
| Coral Shallows | Rainbow reef playground | High bright sun | Turquoise, lime, sky blue, bubblegum | Clear aqua over a colourful reef | Rainbow coral and little fish zooming past under the board |
| Bioluminescent Night | Glow-in-the-dark adventure | Big friendly moon, soft and cool | Navy, indigo, glowing cyan, mint | Deep navy with glowing sparkles | The board drawing a glowing trail on the dark wave |
| Hurricane Alley | Wild, windy, goofy storm | Soft silver light, cartoon lightning flashes | Slate blue, teal, white, electric yellow | Teal-grey with lots of white streaks | A cartoon lightning bolt lighting up the whole barrel |
| Arctic Fjord | Snowy wonderland | Clear cold sun | Ice blue, white, lavender, mint | Milky mint-turquoise | A big iceberg breaking off with a comic "ker-splash" wave |
| Lava Tubes | Bubbly volcano island | Warm glow from friendly lava | Plum, charcoal, warm orange, cream | Dark purple-blue with orange reflections | A steam vent popping the surfer high into the air |

Rules for all biomes:
- One dominant light direction, chosen so the lip is backlit or rim-lit.
- The colour script keeps gameplay colours (section 8) out of the environment
  palette. If a biome is orange, its hazards are not. `ColourScript` in the
  Unity repo checks this.
- Night stays readable: dark blue, never black, with glowing outlines on
  gameplay items.

---

## 7. Characters, boards and props

### 7.1 Surfer
- **A cheerful cartoon hero** with big, expressive eyes, a big smile,
  rounded chunky proportions (head about a quarter of body height), and a
  clear, recognisable silhouette. Age-neutral and friendly. Name and final
  design are an owner decision.
- **Unlockable looks** earned by play (never by payment pressure): outfit
  colours, hats, sunglasses, board stickers and spray trails. One outfit per
  biome is the default (board shorts, glow suit, rain jacket, snow suit with
  bobble hat, volcano-explorer suit).
- **Animation is bouncy and expressive:** squash and stretch on landings,
  overlapping motion on hair and clothes, big readable poses. Driven by sim
  values (`theta` rate, `v`, `carve`), layered with inverse kinematics so the
  feet stay on the deck.
- **Animation list:** ride idle (with a little happy bob), carve up, carve
  down, pump, stall, launch, each grab, spin, backflip, clean landing (with a
  pose or cheer), heavy landing (wobble), stunned (dizzy stars), and one
  slapstick wipeout per cause. Every wipeout ends with the surfer popping up
  with a grin or a shrug.
- **Budget** *(target)*: 8,000 triangles, 45 bones, one 1K texture set on
  High; 4,000 triangles and 512 on Low.

### 7.2 Boards
Three chunky, readable shapes: a long, wide longboard; a short, pointy
shortboard; a wide fish with a swallow tail. Glossy, bright, with simple
graphic patterns. Power-up states are shown by effects around the board
(section 8), not by recolouring it.

### 7.3 Hazards and props
Silly obstacles, built to the hit widths in section 2. No angry or scary
faces; the most a hazard does is look surprised or sleepy.
| Object | Cartoon treatment |
| --- | --- |
| Reef rock | A chunky, rounded-but-lumpy dark rock with a few barnacles and a seagull sometimes standing on it |
| Coral head | A bulbous coral boulder with stubby branches, in a colour outside the biome palette |
| Kelp | A bouncy, wobbly clump of kelp ribbons with round floats, swaying |
| Jellyfish | A round, wobbly jellyfish with a sleepy face, bouncing through the air |
| Ice chunk | A glossy, faceted ice block with a bright highlight, sliding down the face |
| Jet ski, other surfer | Goofy cartoon riders waving or yelling "whoa!", with a big white wake that shows their path early |
| Steam vent | A bubbling patch that goes "bloop bloop" and then puffs a big steam cloud |
| Iceberg | A big, glossy iceberg that wobbles, cracks and breaks off with a comic splash as the `berg` item is passed |

---

## 8. Gameplay readability layer

- **Shape language:** collectibles are round and bouncy, hazards are chunky
  and lumpy, power-ups are star- or gem-shaped and spin. Shape identifies the
  class with colour removed.
- **Colour-blind-safe coding:** class is never carried by hue alone. Hazards
  have a dark body and a bright outline; collectibles are bright with a soft
  glow; each power-up has a unique icon shape.
- **Outline and glow:** one global strength parameter, raised by an
  accessibility setting.
- **Ground truth on the water:** hazards make a ring of cartoon foam that
  spans the hit width; moving hazards leave a wake.
- **Coin lines** sit on a sparkly trail so the line reads as a path to follow.
- **Power-up states on the surfer:** foil lifts the board on a little fin with
  a neat bow wave; magnet shows coins zooming toward the board with
  "whoosh" trails; boost adds speed lines and a rainbow spray. Stun shows
  dizzy stars circling the surfer's head.
- **Telegraphs:** gusts show swirly wind lines crossing the face before they
  arrive; lightning is preceded by the clouds flickering for 0.4 s; an iceberg
  wobbles and cracks before it breaks.
- **Review test:** a 0.5 s glimpse of any gameplay frame, desaturated, at
  phone size, with the sound off. The reviewer must name every hazard and the
  safe line.

---

## 9. Camera and post-processing

The camera is calm and smooth: easy-going flow, not a thrill ride.

| Setting | Value | Notes |
| --- | --- | --- |
| Field of view | about 70° at rest | Widens gently with speed, by at most 8°; boost adds a little more |
| Depth of field | none during play | Menus and results may use soft background blur |
| Motion blur | none | Speed is shown with stylised speed lines instead |
| Follow | trails `theta`, rolls 40% with it | Smooth, damped, no sudden snaps |
| Shake | small and soft, only on wipeouts, landings and shockwaves | Scaled by an accessibility slider down to zero; off by default in calm mode |
| Bubbles on screen | a few round bubbles around the screen edges when the foam ball is close | Never over the centre third |
| Bloom | low, only on sparkles, glowing plankton, lightning and lava | Soft, never washing out colour |
| Vignette | at most 0.15, only as the foam ball closes | |
| Anti-aliasing | MSAA 4x on High, 2x on Mid, FXAA on Low | Outlines need clean edges |

---

## 10. Interface design system

The interface is bright, chunky and friendly, and readable by early readers:
icons first, few words.

### 10.1 Tokens
| Token | Value | Use |
| --- | --- | --- |
| `ocean/900` | `#0E3A5C` | Panels and scrims |
| `ocean/700` | `#16567F` | Raised surfaces |
| `foam/000` | `#FFFFFF` | Primary text and panels on light screens |
| `sand/100` | `#FFF4DC` | Light card backgrounds |
| `sun/500` | `#FFC93C` | Primary action, coins, progress |
| `go/500` | `#3DDC84` | Safe, success, healthy lead |
| `stop/500` | `#FF5A5F` | Danger, low lead |
| `chain/500` | `#33D6FF` | Combo and trick feedback |
| Power-ups | foil `#3B7BFF`, magnet `#FF4FA3`, boost `#FF9F1C` | Chips and icons, always with an icon shape |

Text meets a contrast ratio of 4.5:1. HUD text over the world sits on a
rounded `ocean/900` plate or carries a 2 px dark outline.

- **Type:** one rounded, friendly sans-serif family with tabular numerals
  (for example Nunito or Baloo). Scale: 14, 16, 20, 24, 32, 44, 60. Any text a
  young player must read is under 5 words and paired with an icon.
- **Spacing:** 4 px base unit; components use 8, 12, 16, 24, 32.
- **Shape:** 16 for chips, 20 for buttons and cards, full for pills. Buttons
  have a soft drop shadow and a subtle bottom edge so they look pressable.
- **Touch targets:** at least 56 × 56 dp, 12 dp apart. Nothing interactive in
  the bottom-centre thumb-drag zone during a run.
- **Safe areas:** all HUD respects device insets; test on a notched phone in
  both landscape orientations.

### 10.2 Components
Button (primary, secondary, quiet, disabled), card (level, board), stat row
(shown as stars or bars, not numbers), chip (power-up, warning), meter (lead
over foam, combo timer, level progress), toast (trick, biome), prompt plate,
modal sheet, slider, toggle, tab bar. Each is built once as a UI Toolkit
template with states: default, pressed (squash), focused, disabled.

### 10.3 Motion
| Kind | Duration | Easing |
| --- | --- | --- |
| Press feedback | 100 ms | squash to 92%, spring back |
| Chip or toast in | 200 ms | ease-out-back, small bounce |
| Screen change | 300 ms | ease-in-out, wipe or cross-fade over the live scene |
| Score count-up | 700 ms | ease-out, with coin "tick" sounds |
| Stars on results | 250 ms each | pop in one after another |
A "reduce motion" setting removes bounces and count-ups and leaves fades.

### 10.4 HUD layout
Score top left (outlined label and big number), lead-over-foam meter top
centre, coin pill and a round orange pause button top right, with power-up
and warning chips stacked below them, tutorial prompt in
the lower third (icon and hand animation, at most 5 words), toasts at 30%
height. The centre of the screen stays empty. Menus sit over a live, slowly
moving shot of the current biome with the surfer idling or waving.
The web build (`web/index.html`, `web/style.css`, `docs/look/`) shows this
layout working and is the reference for the Unity HUD.

### 10.5 Iconography
Chunky rounded icons with a 2.5 px stroke on a 24 px grid and a filled,
coloured variant for active states. Every hazard, power-up and trick has an
icon used identically in the HUD, shop, trick book and store art.

---

## 11. Asset standards

| Topic | Standard |
| --- | --- |
| Units | 1 Unity unit = 1 m. Sizes follow the sim; cartoon proportions apply within those sizes |
| Workflow | Toon Lit master material: base colour (sRGB), a light-ramp texture per biome, an optional mask (emission R, outline width G, specular B) |
| Texel density *(target)* | 256 px/m for the surfer and board, 128 px/m for hazards, 64 px/m for background |
| Texture sizes *(target)* | 1K maximum on High, 512 on Mid and Low; ASTC 6×6 |
| Triangles *(target)* | surfer 8k, board 1.5k, hazard 1k to 3k, jet ski with rider 5k, iceberg 8k with two lower levels of detail |
| Levels of detail | 2 per prop; no popping inside 60 m |
| Pivots | on the wave surface at the centre of the hit width, +Y along the surface normal |
| Instancing | GPU instancing on every pooled item; one material per item type |
| Naming | `SR_<Category>_<Name>_<Variant>` for meshes; textures add `_BC`, `_M`, `_R` (ramp); biomes use `Cove`, `Coral`, `Night`, `Storm`, `Arctic`, `Lava` |
| Source files | kept in version control with large-file storage; every asset has a reference sheet in its folder |

Pooling stays as the plan requires: zero instantiation or destruction during a
run, including particles.

---

## 12. Device tiers and frame budget

60 frames per second is a release requirement; the budget is 16.6 ms, with
about 4 ms reserved for simulation, input, audio and the operating system.
The cartoon style is much cheaper than realism, so all three tiers should
look almost the same; higher tiers add polish, not a different look.

| Feature | Low (minimum spec) | Mid | High |
| --- | --- | --- | --- |
| Render scale | 0.8 | 0.9 | 1.0 |
| Wave shader | gradient, 1 flow layer, lip glow, foam | + 2nd flow layer, toon specular | + sparkles, reef detail |
| Outlines | inverted hull on items and surfer | same | + screen-space edge on the wave lip |
| Foam ball | 6 sheets | 10 sheets | 16 sheets with bubbles |
| Spray particles on screen | 150 | 300 | 600 |
| Weather particles | 150 | 400 | 800 |
| Light rays | none | static cones | animated cones |
| Shadows | blob under surfer and items | same | 1 cascade, 1024, soft |
| Post | none | bloom (low) | + vignette, MSAA 4x |
| Draw calls *(target)* | under 70 | under 100 | under 140 |
| Texture memory *(target)* | under 150 MB | under 250 MB | under 400 MB |

- Overdraw: at most 2.5 layers of transparent overdraw averaged over the
  frame, checked in the worst chunk of each biome.
- A 30 fps battery mode exists as a user setting.
- The tier is chosen on first launch by a short benchmark and can be changed
  in settings.

---

## 13. The art passes

Each pass covers the whole game before the next begins, so the game is always
shippable at the quality of the last completed pass. Each ends in a review on a
phone, with the hitbox overlay available.

| Pass | Goal | Main work | Exit criteria |
| --- | --- | --- | --- |
| 0. Style and biome guides | Agree the look | Style frame, character concepts, colour scripts, one painted key frame per biome | Style frame, hero surfer and six key frames approved |
| 1. Blockout and scale | Real size, real camera | Unity grey box matches the web build; camera settings; calibration scene | Golden replays pass; the cartoon surfer and board look right in frame |
| 2. Water and toon shader | Make one wave delightful | Wave shader, lip, curtain, foam ball, spray, Toon Lit master, outlines, in Sunset Cove | The Sunset Cove key frame is matched in engine, and the Low tier holds 60 fps on the minimum-spec phone |
| 3. Lighting and palettes | Six playgrounds | Sky, light ramps, fog, palettes per biome | Calibration screenshots approved for all six; sight distance verified |
| 4. Models and materials | Replace every placeholder | Surfer and outfits, boards, hazards, props, backdrop sets | No grey-box mesh remains; all assets pass the hitbox check |
| 5. Animation | The surfer feels bouncy and alive | Ride, tricks, landings, slapstick wipeouts; IK; moving hazards | Every row in the handoff trick list and every wipeout cause has an animation |
| 6. Effects and weather | Things happen in the water | Pickups, power-up states, gusts, lightning, calving, vents, rain, snow, ash, glow | Every row in the handoff effects list is final; overdraw target met |
| 7. Readability | Easy at speed for young players | Outlines, foam rings, telegraphs, colour-blind review | The 0.5 s glimpse test passes for every biome with 5 fresh viewers, including children in the target age range with a parent present |
| 8. Interface | One friendly system everywhere | Tokens, components, HUD, menus, shop, trick book, icons, motion | No screen uses an off-system colour, size or component |
| 9. Polish and performance | Hold the frame rate | Tier tuning, levels of detail, memory, load times, heat | 60 fps on all three tiers in the worst chunk of every biome for 10 minutes |
| 10. Marketing capture | Sell it honestly | Trailer shots, store screenshots, icon | Captured in engine from real levels |

Passes 0 and 2 are where the look is won or lost: the style frame and the
first delightful wave set the bar for everything else.

---

## 14. If the budget does not hold

Cut in this order; each step keeps the direction intact.

1. Sparkles and reef detail through the water.
2. Animated light rays (fall back to static, then none).
3. Soft shadows (fall back to blob shadows).
4. MSAA 4x (fall back to 2x).
5. Foam-ball bubbles and sheet count, down to the Low column.
6. Particle counts, down to the Low column for every tier.
7. Render scale, down to 0.8 on Mid.

Never cut: the water colour gradient, the bright lip, outlines on gameplay
items, the readability layer, or 60 fps.

---

## 15. Review checklist (every asset and every scene)

- [ ] Correct size; sits correctly on the wave surface
- [ ] Hit width overlay matches the solid silhouette within 10%
- [ ] Rounded, chunky, readable shapes; no thin or noisy detail
- [ ] Reads in silhouette, desaturated, at phone size, from 60 m
- [ ] Friendly: nothing scary, cruel or threatening
- [ ] Uses the biome palette; gameplay colours stay out of the environment
- [ ] Has an outline if it is a gameplay item or the surfer
- [ ] Makes a foam ring or splash on the water it touches
- [ ] Levels of detail, no pop inside 60 m
- [ ] Pooled, instanced, one material
- [ ] Within the triangle, texture and overdraw budget for all tiers
- [ ] Flash, shake and motion respect the accessibility settings
- [ ] Reference sheet filed with the asset

---

## 16. Deliverables and ownership

| Deliverable | When | Owner |
| --- | --- | --- |
| Style frame, character concepts, biome guides and key frames | Pass 0 | Art lead |
| Calibration scene | Pass 1 | Technical artist |
| Wave master shader and Toon Lit master with tier keywords | Pass 2 | Technical artist |
| Lighting, light ramps and skies | Pass 3 | Lighting artist |
| Models, materials, levels of detail | Pass 4 | Contracted art (from Phase 5, per decision 3) |
| Animation set | Pass 5 | Contracted animation |
| Effects library | Pass 6 | Effects artist |
| UI Toolkit theme and component library | Pass 8 | Interface designer |
| Tier benchmark and performance report | Pass 9 | Engineering |

The asset and audio list in `handoff/asset-list.md` is the inventory this
document is applied to. Its last column is filled in as each pass assigns an
owner. Image prompts for every asset are in `docs/art-prompts.md`.
