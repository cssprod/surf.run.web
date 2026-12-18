# Surf Run: image prompts for every piece of artwork

Text-to-image prompts for everything `docs/ART_DIRECTION.md` and
`handoff/asset-list.md` need drawn: key frames, biome references, wave
look-dev, surfer, poses, boards, all 17 gameplay items, effects, textures,
interface, icons, achievements and store art: about 200 prompts.

## How to use this file

1. **Most of these images are reference and concept art, not finished game
   assets.** The game is a real-time 3D Unity build. Models, normal maps,
   shaders and animations are built by artists *from* these images.
   Exceptions that can ship almost as generated: the app icon, achievement
   icons, and tileable base-colour textures (after clean-up).
2. **Store screenshots and the feature graphic must be captured in the game
   engine** (store-listing.md sections 6 and 7; art direction pass 10). Google
   Play treats images that do not show the real game as misleading. The prompts
   in section 12 are marked *composition reference only*. Use them to plan
   shots, never upload them.
3. **Paste the shared style block (S1) at the start of every prompt in
   sections 1 to 9**, then the biome lock (S2) if the prompt names a biome.
   For section 11 (interface), use S3 instead.
4. **Aspect ratios:** the game is **landscape only**. Key frames and gameplay
   views use 16:9 (crop to 19.5:9 later). Character sheets use 3:2. Items and
   icons use 1:1. Textures use 1:1 tileable.
5. Generate 4 variants (`n=4`) for exploration, then edit the best one with a
   preserve list instead of regenerating.
6. **Lock the surfer.** Make the anchor image (5.1) first. Pass it as a
   reference image with every later surfer prompt, and repeat its locked
   description, or the character will change between images.
7. Every hazard must read in silhouette, desaturated, at phone size (art
   direction 8). Check each result in greyscale at 10% size before you accept
   it.

---

## S. Shared blocks

### S1. Shared style block (paste first)
> Photorealistic, physically based image in the style of a professional surf
> photographer shooting from inside the wave with a wide-angle lens in a
> waterproof housing. Real water optics: water is clear and pale green-gold
> where thin near the lip and deep blue-green where thick at the base, with
> sunlight glowing through the curling crest. Natural, energy-conserving light
> from one dominant source. Sharp focus from near to far, deep depth of field.
> Natural contrast, neutral colour grading, no film grain, no lens dirt, no
> chromatic aberration. No watermark, no logos, no text.

### S2. Biome locks (paste after S1 when the prompt names a biome)
- **Sunset Cove:** A tropical point break twenty minutes before sunset. The
  sun is 6 degrees above the horizon, behind and seaward of the wave, so the
  lip is backlit like amber glass. Warm 2,800 K light, warm haze, long light
  shafts. Clean water: thin water glows gold-green, thick water is teal. The
  palette is amber, gold, teal and deep blue, with no saturated orange-red
  objects in the environment.
- **Coral Shallows:** A tropical reef pass in late morning. The sun is high (55
  degrees), white 5,800 K light, crisp hard shadows and clear air. Very clear
  turquoise water, with a colourful coral reef visible through the base of the
  wave and strong rippling caustic light on the reef.
- **Bioluminescent Night:** A warm sea on a moonless night with a faint low
  moon glow and stars. The wave is almost black. The main light comes from
  bioluminescent plankton: wherever the water is disturbed it emits cyan-blue
  light (about 480 nm) that fades within a second or two. Still air and slight
  mist. Dark but readable, honestly lit, not a blue-tinted day.
- **Hurricane Alley:** Open ocean under a storm cell in the afternoon.
  Overcast 7,000 K grey light, low fast-moving clouds, driving diagonal rain,
  wind tearing spray off the lip. Grey-green aerated water with heavy white
  foam streaks running up the face.
- **Arctic Fjord:** A glacier-fed fjord under a low polar sun 10 degrees
  high. Neutral 5,000 K sunlight with strong blue fill from the sky and ice.
  Very clear cold air, light falling snow. The water is milky turquoise from
  glacial flour. Snow-covered cliffs and a glacier face in the distance.
- **Lava Tubes:** A volcanic coast at dusk where lava enters the sea. A dim
  purple-grey sky. The main light is glowing molten lava at about 1,400 K
  (deep orange-red), reflected in the dark water. Black basalt, billowing
  white steam, falling ash, heat shimmer.

### S3. Interface style block (section 11)
> A clean, flat, quiet mobile game interface for a landscape phone screen.
> Dark navy panels (#0B1D2A, raised surfaces #14324A) at 70% opacity over a
> live 3D ocean scene. White primary text and pale blue-grey (#D8E4EA)
> secondary text in a humanist sans-serif with tabular numerals, similar in
> character to Inter. Warm yellow (#FFD166) for the primary action, coins and
> progress; mint green (#4BE0A0) for success; red (#FF4D4D) for danger; cyan
> (#39D5FF) for combos and tricks. 12 px rounded buttons and cards, 8 px
> rounded chips, generous 16 to 24 px spacing, large touch targets.
> Line icons with a 2 px stroke and rounded joins. No glass, wood or water
> textures in the interface itself. No watermark.

---

## 1. Biome key frames (art pass 0, the target for passes 2 and 3)

The single most important images. Each is the frame the engine must match.
16:9, highest quality. Leave room for the HUD: the top band and the corners
are covered by the meter, score, coins and pause button. Keep the centre of
the frame for the surfer and the path ahead.

**1.1 Sunset Cove key frame.** [S1 + S2 Sunset Cove] A view from inside a
large curling barrel wave, camera low and a few metres behind a lone adult
surfer riding high on the curved wall to the right of centre. The wave wall
arcs overhead like a tunnel, about 4 metres in radius, and the lip curls over
the top-left of the frame, glowing translucent amber where the low sun shines
through it from behind. A thin bright ragged lip edge sheds a curtain of lit
droplets. Ahead, the open end of the tube shows sky and sun. Behind the camera
a white foam ball churns, with mist drifting forward into the bottom corners.
A line of three small round gold sand dollars floats on a faint foam trail on
the wall ahead, and one dark, angular wet reef rock with white water around it
breaks the surface further up the face. Fine flow streaks run up the wall and
over the lip. Rail spray arcs off the surfer's board and falls. 16:9.

**1.2 Coral Shallows key frame.** [S1 + S2 Coral Shallows] Inside a clear
turquoise barrel at late morning, camera behind a surfer carving low across the
face. The base of the wave is so clear that a coral reef rushes past beneath,
seen through the water and lit by rippling caustics. Two dark coral heads with
bright white water around them break the surface ahead, one on each side of a
clean line marked by small iridescent white pearls on a foam trail. The lip is
pale aqua and backlit at the top of the frame. Crisp hard sunlight, clear air.
16:9.

**1.3 Bioluminescent Night key frame.** [S1 + S2 Bioluminescent Night] Inside
a black barrel at night, camera behind a surfer whose board draws a glowing
cyan-blue wake across the dark water. Rail spray glows blue-green as it falls
and fades. The lip is a faint glowing line against a starry sky, and the foam
ball behind is a churning cloud of blue light. Ahead, a translucent moon
jellyfish hangs in the air glowing softly violet-white. The wall is lit only by
the bioluminescence. The deep blacks still show a dark blue water texture.
Readable shapes, honest darkness. 16:9.

**1.4 Hurricane Alley key frame.** [S1 + S2 Hurricane Alley] Inside a grey-green
storm barrel, camera behind a surfer leaning into the wall. A bolt of lightning
strikes the open ocean beyond the tube mouth and lights the whole barrel
blue-white for an instant, freezing every raindrop and wind-torn spray droplet
in mid-air. Heavy foam streaks run up the face, and a squall line of spray
crosses the wall diagonally ahead. Low dark clouds race overhead. A jet ski
crosses the face ahead, throwing a high white wake. 16:9.

**1.5 Arctic Fjord key frame.** [S1 + S2 Arctic Fjord] Inside a milky turquoise
barrel in a glacier-fed fjord, camera behind a surfer in a hooded wetsuit.
Small chunks of clear blue-white ice drift down the face ahead, dense and blue
in their cores, white where aerated. Through the tube mouth, a tall glacier
terminus and a large iceberg stand against snowy cliffs. Light snow falls and
melts into the water. A cold low sun rim-lights the lip from behind. 16:9.

**1.6 Lava Tubes key frame.** [S1 + S2 Lava Tubes] Inside a dark barrel off a
black basalt volcanic coast at dusk, camera behind a surfer. Rivers of glowing
orange lava pour into the sea beyond the tube, sending up towering white
steam. Their orange glow reflects across the wet face of the wave and lights
the lip from the shore side. Ahead, a patch of bubbling water erupts into a
pressurised column of white steam right under the surfer's line. Falling ash
and heat shimmer. The gameplay coins are pale and cool-toned so they stand out
from the orange. 16:9.

---

## 2. Biome reference: skies, water and signature moments

Each biome's reference sheet needs a sky, a close study of its water, and its
signature moment (art direction 6).

### 2.1 Sky backplates (2:1, wide panorama)
Use these as reference for the procedural sky and clouds. Prompt pattern:
"[S1 without the wave sentence] A wide panoramic sky plate seen from sea
level, horizon on the lower third, open ocean below, no land in the
foreground. [sky detail]. 2:1."
- **Sunset Cove:** Sun just above the horizon at 6 degrees, a warm gold-amber
  glow, thin high cirrus lit pink and orange, soft warm haze toward the
  horizon, a distant tropical headland with palms in silhouette on one side.
- **Coral Shallows:** A deep blue tropical sky with a high sun out of frame,
  small scattered fair-weather cumulus, a pale turquoise horizon haze, a low
  green island far off.
- **Bioluminescent Night:** A moonless night sky full of stars with the Milky
  Way arcing across, a faint glow from a moon below the horizon, the black sea
  sparkling with tiny blue specks of bioluminescence.
- **Hurricane Alley:** A massive storm cell with low ragged scud racing
  overhead, dark grey-blue shelf cloud, rain curtains in the distance, a single
  lightning bolt, a lighter band at the horizon.
- **Arctic Fjord:** A crisp pale-blue polar sky with a low sun at 10 degrees,
  steep snow-covered fjord walls on both sides, a glacier at the end of the
  fjord, light snow in the air.
- **Lava Tubes:** A dusky purple-grey sky smudged with ash clouds, a volcano
  with a glowing summit inland, lava rivers reaching the coast, huge steam
  plumes catching the orange glow from below.

### 2.2 Water profile close-ups (1:1)
Pattern: "[S1 + S2 biome] A close-up study of the face of a breaking wave,
side-lit, filling the frame, showing how the colour changes from the thin
translucent lip at the top to the thick water at the base, with surface
texture, foam and light. [detail]. 1:1."
- **Sunset Cove:** The thin lip glows amber-gold, shading through gold-green
  to deep teal at the base, with glassy surface and fine wind lines.
- **Coral Shallows:** Crystal clear aqua, with the reef visible through the
  lower water and caustic light patterns dancing on the coral.
- **Bioluminescent Night:** Black water with streaks of cyan-blue light where
  the surface tears and foams, and the light fading behind each disturbance.
- **Hurricane Alley:** Grey-green aerated water, choppy rough surface, thick
  streaks of white foam and wind-blown spray.
- **Arctic Fjord:** Milky opaque turquoise, soft scattering, slush and small
  ice fragments in the surface.
- **Lava Tubes:** Dark water over black sand, mirror-like reflections of
  orange lava glow, steam lifting off the surface.

### 2.3 Signature moments (16:9)
- **Sunset Cove, the amber lip:** [S1 + S2 Sunset Cove] Seen from deep inside
  the barrel looking up and out, the entire curling lip is lit from behind by
  the setting sun and glows like amber glass, droplets falling from its edge
  catching the light like sparks. No surfer. 16:9.
- **Coral Shallows, looking down through the wall:** [S1 + S2 Coral Shallows]
  A view looking down through the transparent lower face of the wave at
  colourful brain and staghorn coral rushing past a metre below the surface,
  sharp caustics on the coral, the surfer's board edge visible at the top of
  the frame. 16:9.
- **Bioluminescent Night, drawing light:** [S1 + S2 Bioluminescent Night] A
  surfer carving a deep turn on a black wave, the board's path and rail spray
  drawing a long glowing cyan-blue line that fades behind them. 16:9.
- **Hurricane Alley, frozen rain:** [S1 + S2 Hurricane Alley] The instant of
  a lightning strike seen from inside the barrel: every raindrop and spray
  droplet frozen as a sharp bright point in the blue-white flash, the wave wall
  lit in hard detail. 16:9.
- **Arctic Fjord, the calving shockwave:** [S1 + S2 Arctic Fjord] A huge
  section of glacier ice calving into the fjord beside the wave, a white
  explosion of water, and a visible ridge of shockwave travelling up the face
  of the barrel toward the surfer. 16:9.
- **Lava Tubes, the vent:** [S1 + S2 Lava Tubes] A column of pressurised white
  steam erupting from a fissure under the water, launching a surfer into the
  air, against glowing lava rock and an orange-lit sky. 16:9.

---

## 3. Wave look development (art pass 2, Sunset Cove)

References for each layer of the wave shader and its effects. [S1 + S2 Sunset
Cove] on each. 16:9 unless stated.

**3.1 The lip edge.** An extreme close-up of the curling lip of a wave seen
from inside, backlit by a low sun: a thin, bright, slightly ragged edge of
water pouring over, a sheet of translucent water below it, and a curtain of
individual lit droplets falling from the edge. The edge is the brightest line
in the frame.

**3.2 Close-out curtain.** From inside a barrel, the lip has thrown forward
and slammed down ahead, sealing the tube with a falling sheet of thick
translucent water. The light inside the barrel dims by about a stop. The sun
refracts through the curtain as a soft gold glow.

**3.3 The foam ball.** A look backward inside a barrel at the churning foam
ball chasing the surfer: a dense white leading front of turbulent foam,
layered soft clouds of whitewater behind it, and fine mist blowing forward
ahead of it, backlit by the sun.

**3.4 Swallowed by the foam.** A first-person view from the moment the foam
ball overtakes the camera: the frame filled with bright churning white mist
and foam, shapes of water barely visible, droplets on the lens at the edges
only.

**3.5 Flow streaks on the face.** A close-up of the wall of a wave showing
fine foam streaks and wind lines being drawn upward along the face and over
the lip, glassy water between them, a sense of strong upward flow.

**3.6 Rail spray.** A surfer's board carving hard across a wave face, a fan
of spray thrown off the downhill rail in a clean ballistic arc. Each droplet is
lit gold on the sun side and tinted by the sky on the other.

**3.7 Landing splash.** A surfboard landing flat on a wave face after an
aerial, a ring of spray bursting outward in all directions from the impact.

**3.8 Wipeout burst.** A surfer falling off their board at speed, a
directional burst of spray and whitewater thrown forward along their line of
travel.

**3.9 Light shafts.** Inside a barrel, sunlight streaming through the curling
lip in distinct volumetric shafts that cut through hanging sea mist.

**3.10 Lens water.** A view through a water-housing camera port just after a
splash: a few large clear droplets and a thin sheet of water across the
corners and edges of the frame, distorting the view there. The centre of the
frame is clear and sharp, showing the barrel ahead.

**3.11 Caustics on the board.** A close-up of a surfboard deck and the
surfer's feet in thin, sunlit water, with bright rippling caustic light
patterns crossing the deck and wax.

---

## 4. Atmosphere and weather (art passes 3 and 6)

[S1 + S2 biome] on each. 16:9.

**4.1 Sunset Cove sea haze.** A long view down a breaking wave at sunset,
warm golden haze softening the distant wave wall, the far end of the wave
fading toward the sky colour.

**4.2 Hurricane Alley rain on water.** A close-up of heavy rain hitting the
surface of a wave, each drop leaving a small ring and splash, the surface
darker and rougher, wind streaking the spray sideways.

**4.3 Arctic Fjord snow on water.** Snowflakes falling onto a moving wave face
and vanishing as they touch the water, a dusting of snow settled on the
stationary rocks and ice nearby.

**4.4 Lava Tubes ash and steam.** Flakes of grey ash and glowing embers
falling through steam over dark water, some sizzling as they land, heat
shimmer above a lava flow behind.

**4.5 Bioluminescent Night mist.** A still, dark sea with a thin layer of
mist over the water, lit from below by soft blue bioluminescent glow where
small waves break.

---

## 5. Surfer character (art pass 4)

Realistic, slightly idealised adult, not a celebrity, not child-like.

**5.1 Character anchor (make first, then always pass as a reference).**
A photorealistic full-body character reference sheet of one original adult
surfer, about 28 years old, athletic lean build, about 1.75 m tall, sun-tanned
skin, shoulder-length dark brown hair wet and clumped, short stubble, calm
focused expression, wearing a plain black short-sleeve spring wetsuit with
thin blue-grey side panels and no logos. Shown in a neutral standing A-pose
from four angles: front, three-quarter, side and back, evenly spaced on a
plain light grey studio background. Soft, even, shadowless studio lighting for
modelling reference, with real wet skin and neoprene texture. 3:2. No text, no
logos.

Lock these traits in every later surfer prompt: *"the same surfer as the
reference image: athletic adult, about 28, sun-tanned, wet shoulder-length
dark brown hair, short stubble, calm focused expression."*

**5.2 Outfit variants (each a four-view sheet, 3:2, same background).**
Pattern: "[locked traits] Character reference sheet, neutral A-pose, front,
three-quarter, side and back, plain light grey background, even shadowless
light. Wearing [outfit]."
- Sunset Cove and Coral Shallows: board shorts in a muted sea-green print and
  a fitted rash vest in sand beige.
- Bioluminescent Night: a black long-sleeve 2 mm wetsuit with fine reflective
  piping down the arms and legs.
- Hurricane Alley: a full 4/3 mm black wetsuit with dark grey shoulder panels.
- Arctic Fjord: a 5/4 mm hooded black wetsuit, neoprene boots and gloves, only
  the face showing.
- Lava Tubes: a charcoal full wetsuit with a heat-resistant matte texture and
  dark booties.

**5.3 Wet material study.** A photorealistic close-up of the surfer's
shoulder, neck and hair just after surfacing: wet skin with water beads and a
light sheen, wet neoprene with a thin glossy water film, hair in wet clumps
with droplets. Natural daylight. 1:1.

**5.4 Face expression sheet.** [locked traits] A sheet of six head close-ups
in a row: focused, effort (gritted teeth), joy after a landing, surprise in
mid-air, stunned and dazed, and grimacing in a wipeout. Even studio light,
plain grey background. 3:2.

---

## 6. Poses for animation reference (art pass 5)

Every trick in `tricks.json`, every movement in art direction 7.1, and one
wipeout per sim cause (`foam`, `landing`, `rock`, `coral`, `ice`, `crash`).
Pattern for all: "[S1 + S2 Sunset Cove] [locked surfer traits, reference
image attached] The surfer on a 6-foot shortboard, [pose]. Camera at the
side, full body in frame, sharp action freeze, body mechanics clearly visible.
3:2."

Ride states:
- **6.1 Ride idle:** cruising across the wave face in a relaxed athletic
  stance, knees bent, arms loose, weight centred, eyes looking down the line.
- **6.2 Carve up:** driving up the face toward the lip, leaning into the
  wave, back arm trailing, weight on the back foot, board on its rail.
- **6.3 Carve down:** dropping down the face, weight shifting onto the front
  foot, body compressed, leading arm pointing down the line.
- **6.4 Pump:** mid-pump, knees compressing and extending, arms swinging to
  generate speed along a flat section.
- **6.5 Stall:** dragging the back hand in the wave face to slow down, weight
  far back on the tail, deep inside the barrel.
- **6.6 Launch:** leaving the lip and launching into the air, legs extending,
  arms rising, board just leaving the water with spray falling from the rail.

Tricks (in the air above the lip, the curling wave below):
- **6.7 Spin:** mid-rotation of a 360 air, body twisted, head leading the
  turn, board still under the feet.
- **6.8 Backflip:** upside down at the top of a backflip, body tucked, board
  overhead, the wave and sky inverted behind.
- **6.9 Rail Grab:** crouched in the air, the front hand gripping the board's
  toe-side rail between the feet.
- **6.10 Tail Grab:** knees pulled up, the back hand grabbing the tail of the
  board behind the back foot.
- **6.11 Stalefish:** the back hand reaching behind the back leg to grab the
  heel-side rail, legs bent, a stylish twisted shape.

Landings:
- **6.12 Clean landing:** landing smoothly on the wave face, knees absorbing
  the impact, arms balanced, a neat ring of spray.
- **6.13 Heavy landing:** landing hard and slightly off-balance, deep crouch,
  one hand touching the water, a big splash.

Stunned:
- **6.14 Stunned:** riding upright but wobbling, one arm raised to the face,
  a translucent jellyfish tentacle draped across the shoulder, dazed
  expression.

Wipeouts (one per sim cause):
- **6.15 Foam (`foam`):** swallowed from behind by the churning foam ball, the
  body tumbling in whitewater, the board flying free.
- **6.16 Landing (`landing`):** landing sideways from an aerial, the board
  catching an edge, the surfer pitching forward over the nose.
- **6.17 Rock (`rock`):** the board striking a dark wet reef rock, the surfer
  thrown forward off the board, spray bursting from the impact.
- **6.18 Coral (`coral`):** the fin clipping a coral head, the board stopping
  dead and the surfer launched over the front.
- **6.19 Ice (`ice`):** the board slamming into a chunk of blue-white ice, ice
  shards and spray scattering, the surfer falling sideways. Use S2 Arctic
  Fjord.
- **6.20 Crash (`crash`):** colliding with a jet ski crossing the wave face,
  both throwing heavy spray, the surfer knocked off. Use S2 Hurricane Alley.

---

## 7. Boards (art pass 4)

Three real shapes (art direction 7.2). Pattern: "A photorealistic product
reference sheet of an original surfboard, [shape], shown from the top deck,
the bottom, and the side profile, laid out on a plain light grey studio
background with soft even light. Glossy fibreglass with a clear-coat sheen,
real-world proportions, no logos, no text. 3:2."
- **7.1 Longboard:** a 9'0" (2.75 m) longboard with a wide rounded nose and a
  single large centre fin, deck in a pale cream resin tint with a natural
  stringer, worn wax on the deck.
- **7.2 Shortboard:** a 6'0" (1.83 m) shortboard with a pointed nose, thruster
  three-fin setup, a white deck and a pale sea-blue rail band.
- **7.3 Fish:** a 5'6" (1.68 m) fish with a wide outline and a deep swallow
  tail, twin keel fins in clear resin, a soft sand-coloured deck.
- **7.4 Deck wax detail:** an extreme close-up of a surfboard deck where the
  feet go: bumpy rubbed surf wax with a rough matte texture, breaking up the
  glossy fibreglass around it. 1:1.
- **7.5 Fin detail:** a close-up of clear resin fins on a board bottom,
  refracting the light, water beading on the glassy surface. 1:1.

---

## 8. Gameplay items: reference sheets (art pass 4)

All 17 items in the asset list. **Shape language:** coins round, hazards angular
or spiked, power-ups faceted. Hazards are dark in the core with a bright rim.
Prompt pattern for all: "A photorealistic reference sheet of [item], shown
from three angles (front, three-quarter, side) plus one close-up of the
surface material, on a plain mid-grey background with soft even light, real
scale noted by a small 1 m scale bar. [detail]. 1:1. No text other than the
scale bar, no logos."

Then a second image of each **in context**: "[S1 + S2 biome] The [item] on the
face of a barrel wave ahead of the camera, at 20 to 60 m, readable at a
glance against the water. 16:9."

### Coins (round, bright, with a dark outline of spray)
- **8.1 Sand dollar (`dollar`):** a real sand dollar shell, flat and round,
  with its five-petal pattern, about 15 cm, bleached bright warm gold-cream and
  wet, floating upright on the wave face with a thin rim of dark spray around
  it.
- **8.2 Pearl (`pearl`):** a large lustrous pearl about 12 cm across, with an
  iridescent pink-white nacre surface and a soft sheen. *Arctic Fjord clash:
  in that biome give it a warm gold tint so it doesn't vanish against ice.*
- **8.3 Wax bar (`wax`):** a small round puck of surf wax with a rubbed
  textured top, about 10 cm, in bright cyan. *Clashes in Sunset Cove, Coral
  Shallows and Hurricane Alley: make the shape a round puck, not a box, and
  agree the colour per biome against the colour script.*

### Hazards (angular, dark core, bright rim, white water at the base)
- **8.4 Reef rock (`rock`):** a wave-worn dark basalt rock about 1.7 m wide,
  angular and jagged, wet and glossy below the splash line, barnacles and a
  dark wet band where the water recedes, white water foaming around its base.
  *Lava Tubes clash: in that biome the rim must be cool, not orange.*
- **8.5 Coral head (`coral`):** a rounded brain coral boulder topped with sharp
  branching staghorn coral, about 1.7 m wide, saturated only where sunlit, with
  subsurface glow, breaking the surface with white water around it. *Clashes in
  Sunset Cove and Lava Tubes: use cool violet or white coral there, not
  orange.*
- **8.6 Kelp (`kelp`):** a tangle of giant kelp fronds and gas floats breaking
  the surface, about 1.7 m wide, translucent amber-green blades swaying in the
  flow, with a smooth oily slick on the water around it.
- **8.7 Jellyfish (`jelly`, airborne):** a moon jellyfish about 0.8 m across,
  translucent with a thin-film sheen and four pale violet rings, trailing
  tentacles, flung into the air by spray and hanging above the wave face. In
  the night biome it glows faintly.
- **8.8 Ice chunk (`ice`, drifts down the face):** a bergy-bit chunk of
  glacier ice about 1.8 m wide, angular, deep blue where dense and bright
  white where aerated, meltwater streaks, refracting like glass. *Arctic Fjord
  clash: give it a dark blue core and a strong rim so it separates from the
  pale water.*
- **8.9 Jet ski (`jetski`, crosses the face):** an original modern stand-up
  personal watercraft with no brand markings, a red and white hull, a rider in
  a black wetsuit and a life vest, throwing a high white rooster-tail wake that
  shows its path. *Lava Tubes clash: use a white and teal hull in that biome.*
- **8.10 Other surfer (`surfer`, crosses the face):** a different original
  surfer (not the hero) in a purple rash vest on a white shortboard, dropping
  in across the line, with a clear spray trail showing their path.

### Events (the biome rules)
- **8.11 Wind gust (`gust`):** [S2 Hurricane Alley] a squall line of
  wind-torn spray sweeping diagonally across the wave face, a band of
  darkened, ruffled water and spray streaks blowing sideways, arriving ahead
  of the surfer. 16:9.
- **8.12 Iceberg (`berg`):** [S2 Arctic Fjord] a tall iceberg about 30 m high
  at a glacier terminus beside the wave, cracks glowing blue in its face, a
  slab beginning to calve away. Full reference sheet plus a context image.
- **8.13 Lightning (`bolt`):** [S2 Hurricane Alley] the sky above the barrel
  brightening just before a lightning strike, a branching bolt hitting the sea
  just beyond the lip. 16:9.
- **8.14 Steam vent (`vent`):** [S2 Lava Tubes] a hydrothermal fissure under
  the wave face: first a patch of churning bubbling water, then a pressurised
  white steam column blasting upward. Make two images: before and during.

### Power-ups (faceted, rotating, each with a unique shape)
- **8.15 Hydro-foil (`foil`):** a faceted, gem-like stylised hydrofoil fin,
  a mast and wings in deep electric blue carbon and polished metal, hovering
  and slowly turning above the wave face, with a small clean bow wave beneath
  it. *Bioluminescent Night clash: separate it from the cyan glow with a
  white-blue metallic finish and a strong outline.*
- **8.16 Pelican magnet (`magnet`):** a faceted low-angle sculpture of a
  pelican in flight in magenta-pink enamel, wings spread, carrying a small
  horseshoe magnet in its beak, hovering above the wave.
- **8.17 Nitro spray (`nitro`):** a faceted, gem-cut canister with a nozzle,
  in amber-orange anodised metal, faint heat haze rising from it, hovering above
  the wave. *Sunset Cove clash: use a bright white-orange rim and a dark
  faceted core so it pops against the amber.*

---

## 9. Effects (art pass 6)

[S1 + S2 biome] on each, 16:9, the surfer in frame where it applies.

- **9.1 Coin pickup sparkle:** the instant a gold sand dollar is collected, a
  small burst of lit spray droplets and soft golden glints radiating outward.
- **9.2 Pearl pickup:** a pearl being collected, an iridescent shimmer and a
  delicate ring of droplets.
- **9.3 Foil ride:** the surfer riding with the board lifted about half a
  metre above the water on a visible hydrofoil strut, a clean thin bow wave
  slicing the surface beneath.
- **9.4 Magnet:** the board pulling a line of gold sand dollars toward it,
  each leaving a thin streak of spray.
- **9.5 Boost:** the surfer at high speed with elongated streaks of spray and
  heat haze trailing from the board, the wave rushing past.
- **9.6 Stun:** a brief crawl of pale electric light over the surfer's body
  and board after a jellyfish sting.
- **9.7 Lightning flash** [Hurricane Alley]: the barrel lit blue-white by a
  nearby strike. Also make a softer version for the reduced-flash setting, the
  barrel brightened gently by a distant flash.
- **9.8 Gust:** [Hurricane Alley] the surfer leaning into a sideways blast of
  wind, spray streaming off the board and the lip in the gust direction.
- **9.9 Berg shockwave:** [Arctic Fjord] a raised ridge of water racing up
  the face of the wave toward the surfer after an iceberg calves.
- **9.10 Vent launch:** [Lava Tubes] the surfer launched upward by a column of
  steam, droplets and steam swirling around the board.
- **9.11 Bioluminescent wake:** [Night] the glowing wake and rail spray
  fading from bright cyan to dark over a second behind the board.
- **9.12 Close-out darkening:** the inside of the barrel going a stop darker
  as the curtain seals the lip ahead.

---

## 10. Tileable textures (base colour starting points)

These can be used as starting points for base-colour maps after clean-up.
Normal, roughness and mask maps are made from them in Substance or similar,
not by the image model. Pattern for all: "A seamless tileable texture, viewed
straight down, of [surface], filling the frame edge to edge, lit with flat,
even, shadowless light so no lighting is baked in, natural colour, realistic
detail. 1:1. No objects, no text."

- **10.1 Foam sheet:** white sea foam with lacy bubbles and holes showing dark
  water through it.
- **10.2 Foam streaks:** long thin parallel streaks of foam on dark water, as
  drawn up a wave face by the flow.
- **10.3 Caustic pattern:** a greyscale underwater caustic light network,
  bright thin wavy lines on black, high contrast.
- **10.4 Water ripples (height reference):** a greyscale height map of small
  wind ripples on water, mid-grey average, soft.
- **10.5 Wet basalt:** wet dark volcanic basalt rock, pitted and rough, with
  small barnacles.
- **10.6 Reef limestone:** wave-worn pale limestone reef rock with algae
  patches and shell fragments.
- **10.7 Brain coral:** the meandering ridged surface of brain coral, natural
  ochre and green.
- **10.8 Staghorn coral bed:** a dense bed of branching staghorn coral seen
  from above, for the reef under Coral Shallows.
- **10.9 Kelp blade:** translucent amber-green giant kelp blade surface with
  fine veins.
- **10.10 Glacier ice:** clear blue glacier ice with trapped bubbles and
  white cracks.
- **10.11 Black sand and basalt:** wet black volcanic sand with small basalt
  pebbles, for the Lava Tubes seabed.
- **10.12 Cooled lava crust:** dark cooled lava crust with glowing orange
  cracks (used as an emissive mask reference).
- **10.13 Neoprene:** black wetsuit neoprene with fine knit texture.
- **10.14 Surf wax:** rubbed bumpy surf wax on a white board.
- **10.15 Fibreglass:** glossy white fibreglass with a faint woven cloth
  pattern.
- **10.16 Sand dollar shell:** the textured surface of a sand dollar with its
  petal pattern, bleached cream.
- **10.17 Barnacles:** a dense cluster of barnacles on wet rock.
- **10.18 Snow-covered rock:** dark rock with patches of fresh snow, for Arctic
  Fjord cliffs.

---

## 11. Interface (art pass 8)

Image models are weak at exact layout and small text. Use these as mood and
layout references, then build the real screens in UI Toolkit from the tokens.
Prefix every prompt with S3. 16:9 landscape phone screen.

- **11.1 In-run HUD:** [S1 + S2 Sunset Cove behind] A gameplay screen inside a
  barrel wave. At the top centre, a slim horizontal meter labelled "LEAD" in
  mint green showing distance ahead of the foam, with a large tabular score
  "12,480" under it. Top right, a coin count with a gold coin icon "245", and
  below it a small blue chip with a hydrofoil icon. Top left, a round pause
  button. A cyan toast reading "RAIL GRAB +500" at 30% height. The centre and
  bottom of the screen are completely clear.
- **11.2 Main menu:** A main menu over a live, slowly moving view of the
  Sunset Cove barrel. The title "Surf Run" in a bold clean sans-serif on the
  left, a large yellow "Play" button, and quiet secondary buttons "Boards",
  "Tricks" and "Settings" stacked beneath. Left half used for the menu, right
  half showing the wave.
- **11.3 Level select:** Five level cards in a horizontal row, each with a
  small photographic thumbnail of its biome (Sunset Cove, Coral Shallows,
  Bioluminescent Night, Hurricane Alley, Arctic Fjord), a name, a best score,
  and a lock icon on the last two. A sixth card for "Lava Tubes" marked
  "Bonus".
- **11.4 Board shop:** Three board cards side by side, "Longboard",
  "Shortboard" and "Fish", each with a top-down board image, three stat bars
  (speed, carve, landing) and a yellow price button with a coin icon.
- **11.5 Trick book:** A list of five tricks, "Spin", "Rail Grab", "Tail
  Grab", "Backflip" and "Stalefish", each row with a line icon, a score value
  and an unlock level. Locked rows dimmed.
- **11.6 Results screen:** A finished-level card: "Sunset Cove complete", a
  score count, coins earned, best trick. Two buttons the same size side by
  side: a yellow "Watch an ad: 60 → 120 coins" and a quiet "No thanks". A
  "Next" button below.
- **11.7 Pause and settings:** A modal sheet with toggles and sliders:
  "Reduce flash", "Reduce motion", "Screen shake", "Hazard outline strength",
  "Graphics quality: Low / Mid / High", "30 fps battery mode".
- **11.8 Tutorial prompt:** A prompt plate in the lower third reading "Drag up
  to climb the wall" with a simple hand-and-arrow line icon, over gameplay.

### 11.9 Icon set (one icon per prompt, 1:1)
Pattern: "A single minimal line icon on a 24 px grid, 2 px uniform white
stroke with rounded joins and caps, on a plain dark navy (#0B1D2A) background,
centred with generous padding, flat vector style, no fill, no text, no
gradients. The icon shows [subject]." Then also make a filled variant for
active states.
- Coins: a sand dollar (circle with a five-petal star), a pearl (circle with
  a highlight), a wax puck (round disc with rubbed texture lines).
- Hazards: a jagged rock, a branching coral, a kelp frond with a float, a
  jellyfish, an angular ice chunk, a jet ski side view, a surfer silhouette.
- Events: wind gust lines, an iceberg with a crack, a lightning bolt, a steam
  plume rising from a crack.
- Power-ups (each its own outline shape): a hydrofoil (mast and wing), a
  pelican in flight, a nitro canister with a spray burst.
- Tricks: a circular arrow around a board (Spin), a looping arrow over a board
  (Backflip), a hand on the board edge (Rail Grab), a hand on the tail (Tail
  Grab), a hand behind the leg on the board (Stalefish).
- Interface: pause, settings gear, coin stack, lock, trophy, shop bag, back
  arrow, replay arrow, sound on and off, vibration.

---

## 12. Store and Play Games art

### 12.1 App icon (512 × 512, can ship after clean-up)
Make four variants, test at 48 px and in a circle crop:
- **A. Barrel and surfer:** A bold, simple app icon of a curling barrel wave
  seen from inside, the lip glowing amber against a deep teal tube, with a tiny
  dark silhouette of a surfer riding in the centre. Photorealistic water
  simplified to a strong graphic shape, high contrast, the curl filling the
  square edge to edge. No text, no border, no rounded corners. 1:1.
- **B. Barrel only:** The same curling amber-lit barrel, no surfer, the
  spiral of the tube forming a strong circular shape centred in the square.
- **C. Lip close-up:** An extreme close-up of a glowing amber wave lip curling
  over a dark teal hollow, droplets catching the light, a bold diagonal
  composition.
- **D. Night variant (seasonal):** The same barrel at night, outlined by
  glowing cyan bioluminescence on black.

### 12.2 Feature graphic (1024 × 500): composition reference only
Upload an engine capture, not this image (store-listing section 7).
"[S1 + S2 Sunset Cove] A wide view inside a barrel wave, a surfer in the right
third riding high on the wall, the glowing backlit lip filling the left side,
the centre kept simple and clear. Adult surfer, realistic. Room for the words
'Surf Run' in the upper left. 1024 × 500 landscape."

### 12.3 Screenshot planning (composition reference only, do not upload)
Use the key frames in section 1 to plan the 8 shots in store-listing section
6, then capture each from a recorded replay in the engine. Shots 1, 3, 4, 5
and 6 use key frames 1.1, 1.4, 1.3, 1.5 and 1.6. Shot 2: key frame 1.2 with
the surfer in a Tail Grab above the lip (pose 6.10). Shots 7 and 8: interface
references 11.4 and 11.6.

### 12.4 Achievement icons (18, each 512 × 512)
Play Games crops these to a circle, so keep the subject centred inside 80%
of the square. Pattern: "A circular badge-style achievement icon, a single
centred photorealistic-but-simplified subject on a deep navy background
(#0B1D2A) with a thin warm yellow (#FFD166) ring, strong silhouette that reads
at 64 px, no text, no logos. The subject is [subject]. 1:1."

| Achievement | Subject |
| --- | --- |
| First Wave | a single small curling wave at sunset with a tiny surfer inside |
| Round and Round | a surfboard mid-spin with a circular spray trail |
| Tail End | a hand gripping the tail of a surfboard |
| Pocket Change | a small stack of three gold sand dollars |
| New Stick | a brand-new white shortboard standing upright |
| Coral Crossing | a coral head breaking turquoise water |
| Night Glow | a glowing cyan wake curling on black water |
| Eye of the Storm | a lightning bolt striking through a dark spiral cloud |
| Cold Water | an ice chunk floating on milky turquoise water |
| Into the Fire | a steam column rising from glowing lava rock |
| Heels Over Head | a surfer silhouette upside down in a backflip |
| Behind the Back | a surfer grabbing the heel rail behind their leg (stalefish) |
| Chain Reaction | three linked cyan rings like a chain |
| String of Pearls | a curved line of five pearls on a foam trail |
| Pearl Diver | a single large lustrous pearl in an open shell |
| Quiver | three surfboards (longboard, shortboard, fish) fanned side by side |
| Long Haul | a long wave peeling into the distance at golden hour |
| Seasoned | a worn, wax-covered board with sun-faded rails |

Achievement names are provisional until the tuning freeze; re-check
`achievements.json` before making the final icons.

---

## Checklist: what each prompt feeds

| Section | Feeds art pass | Owner (art direction 16) |
| --- | --- | --- |
| 1, 2 | 0: reference sheets and key frames | Art lead |
| 3, 4 | 2 and 3: water, lighting, atmosphere | Technical artist, lighting artist |
| 5, 7, 8, 10 | 4: models and materials | Contracted art |
| 6 | 5: animation | Contracted animation |
| 9 | 6: effects | Effects artist |
| 11 | 8: interface | Interface designer |
| 12 | 10: marketing (icon, achievements; captures in engine) | Art lead |
