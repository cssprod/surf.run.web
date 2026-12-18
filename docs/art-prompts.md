# Surf Run: image prompts for every piece of artwork

Text-to-image prompts for everything `docs/ART_DIRECTION.md` and
`handoff/asset-list.md` need drawn, in the kid-friendly cartoon 3D style:
home screen, key frames, biome references, the wave, the hero surfer, poses,
boards, all 17 gameplay items, effects, textures, interface, icons,
achievements and store art.

## How to use this file

1. **Most of these images are concept and reference art.** The game is a
   real-time 3D Unity build: models, shaders and animations are built *from*
   these images. The app icon and achievement icons can ship after clean-up.
2. **Store screenshots and the feature graphic must be captured in the game
   engine.** Google Play treats images that do not show the real game as
   misleading. Section 12's prompts for those are *composition reference only*.
3. **Paste the shared style block (S1) at the start of every prompt in
   sections 1 to 10**, then the biome block (S2) if the prompt names a biome.
   Interface prompts (section 11) use S3.
4. **The game is landscape only.** Gameplay images 16:9, character sheets 3:2,
   items and icons 1:1.
5. Generate 4 variants (`n=4`) when exploring. When one is close, edit it with
   a preserve list ("change X; keep everything else the same") instead of
   regenerating.
6. **Lock the hero.** Make the hero anchor (5.1) first. Attach it as a
   reference image to every later surfer prompt and repeat its locked
   description, or the character will change between images.
7. Check every hazard in greyscale at 10% size: it must still read.

---

## S. Shared blocks

### S1. Shared style block (paste first)
> A bright, cheerful, stylised 3D cartoon render, like a still from a modern
> animated family film. Rounded, chunky, toy-like shapes with soft bevelled
> edges. Soft toon shading with gentle colour-tinted shadows and a warm rim
> light, clean simple textures, thin dark outlines on characters and objects.
> The water is glossy and smooth, shading from a light bright colour at the
> curling lip to a deep saturated colour at the base, with white cartoon foam
> with scalloped edges and little star-shaped sparkles. Happy, relaxed,
> easy-going mood. Clean, uncluttered composition. No realism, no scary
> elements, no watermark, no logos, no text.

### S2. Biome blocks (paste after S1 when the prompt names a biome)
- **Sunset Cove:** a golden beach-party evening. A big warm sun low in the sky
  behind the wave makes the curling lip glow gold like honey. Peach and
  coral-pink sky with puffy golden clouds, a palm-covered island in the
  distance. Water from bright aqua at the lip to deep teal.
- **Coral Shallows:** a sunny rainbow reef playground at midday. Bright blue
  sky with round white clouds, crystal-clear aqua water, and a colourful
  cartoon coral reef with little fish visible under the wave.
- **Bioluminescent Night:** a magical glow-in-the-dark night. A big friendly
  moon and twinkling stars over a deep navy-blue sea (never pure black).
  Wherever the water moves, it glows with cyan and mint sparkles.
- **Hurricane Alley:** a wild but goofy windy storm. Swirling slate-blue and
  white cartoon clouds, short bright rain streaks, teal-grey water with lots
  of white foam streaks, and a zig-zag electric-yellow cartoon lightning bolt
  in the distance. Exciting, not scary.
- **Arctic Fjord:** a sparkling snowy wonderland. Clear pale-blue sky, round
  snowy mountains, a shiny glacier and chunky icebergs, big soft snowflakes
  falling. Milky mint-turquoise water with ice-blue and lavender accents.
- **Lava Tubes:** a bubbly volcano island at dusk. A plum and lavender sky, a
  round friendly volcano puffing smoke rings, warm orange lava rivers glowing
  on dark rounded rocks, fluffy white steam clouds. Dark purple-blue water with
  orange reflections.

### S3. Interface style block (section 11)
> A bright, friendly, chunky mobile game interface for a landscape phone
> screen, easy for young children to use. Rounded deep ocean-blue panels
> (#0E3A5C) and cream cards (#FFF4DC) with 20 px rounded corners and soft drop
> shadows. Big pressable buttons with a soft bottom edge. Sunny yellow
> (#FFC93C) for the main action and coins, green (#3DDC84) for success, coral
> red (#FF5A5F) for danger, bright cyan (#33D6FF) for tricks and combos. A
> rounded, friendly sans-serif font with very few words, always paired with a
> big icon. Chunky rounded line icons. Lots of space, large touch targets. No
> watermark.

---

## 0. Home screen

**0.1 Home screen (single prompt, everything included).**

```
A bright, cheerful, stylised 3D cartoon home screen for a landscape mobile surfing game called "Surf Run", 16:9, like a still from a modern animated family film.

Background, filling the whole screen: a big, glossy, curling cartoon wave on a golden beach-party evening. A huge warm sun sits low behind the wave, so the rounded curling lip glows gold like honey, and little droplets and star-shaped sparkles pop off its scalloped white foam edge. The water shades from bright aqua near the lip to deep teal at the base, with smooth flowing white speed lines running up the face. Peach and coral-pink sky with puffy golden clouds, a small palm-covered island in the distance. On the right half, a happy cartoon surfer with big expressive eyes, a huge smile, chunky rounded proportions, messy hair and bright board shorts rides the wave on a colourful surfboard, waving at the viewer, with a playful fan of spray behind the board. A seagull floats nearby. Soft toon shading, warm rim light, thin dark outlines, rounded toy-like shapes. Happy, relaxed, easy-going mood.

Interface, on the left side: the title "Surf Run" (EXACT, verbatim) in big, chunky, rounded, bubbly letters, white with a deep ocean-blue outline and a slight wave-shaped tilt. Below it, one giant sunny-yellow (#FFC93C) rounded button with a soft shadow and a white play-triangle icon, with the word "Play" in a rounded friendly font. Under that, a row of three smaller round, deep ocean-blue (#0E3A5C) icon buttons: a surfboard icon, a star icon and a gear icon. In the top right corner, a rounded pill showing a shiny gold coin icon and the number "245". Big touch targets, lots of space, very few words. Each piece of text appears once and is perfectly legible.

No watermark, no logos, no extra text.
```
16:9, high quality, `n=4`. If the title comes out garbled, add "spelled
S-U-R-F R-U-N" after it, or remove the interface paragraph and lay the buttons
over the image in an editor.

---

## 1. Biome key frames (art pass 0)

The frames the engine must match. 16:9, highest quality. Keep the top band
and corners simple (HUD goes there) and the centre for the surfer and the path
ahead.

**1.0 Style frame (make first).** [S1 + S2 Sunset Cove] A view from inside a
big curling cartoon barrel wave, camera a few metres behind the cartoon hero
surfer riding high on the curved wall right of centre. The wave arcs overhead
like a glossy tunnel, the gold-glowing lip curling across the top. Ahead, a
line of three shiny round gold sand dollars bounces on a sparkly foam trail,
and a chunky dark rock with a white foam ring around it sits further up the
wall. Behind the camera, a fluffy tumbling foam ball of cartoon suds with
bubbles popping off it. 16:9.

**1.1 Sunset Cove.** Same as 1.0, used as the biome's key frame.

**1.2 Coral Shallows.** [S1 + S2 Coral Shallows] Inside a clear aqua cartoon
barrel, camera behind the hero carving low across the face. Through the clear
base of the wave, a rainbow reef with little fish zooms past. Two bulbous
coral boulders with foam rings sit ahead, one on each side of a line of
shimmering pearls on a sparkly trail. 16:9.

**1.3 Bioluminescent Night.** [S1 + S2 Bioluminescent Night] Inside a deep
navy cartoon barrel at night, camera behind the hero, whose board draws a
glowing cyan trail across the water. Spray glows mint as it falls. Ahead, a
round, sleepy-faced jellyfish bobs in the air, glowing softly, with a bright
outline. A big moon peeks through the tube mouth. 16:9.

**1.4 Hurricane Alley.** [S1 + S2 Hurricane Alley] Inside a teal-grey cartoon
barrel on a windy day, camera behind the hero leaning into the wall with hair
blowing. A zig-zag yellow cartoon lightning bolt flashes beyond the tube mouth
and lights up the barrel. Swirly wind lines cross the face ahead, and a goofy
jet-ski rider in a yellow raincoat crosses the wave yelling "whoa!", with a
big white wake. 16:9.

**1.5 Arctic Fjord.** [S1 + S2 Arctic Fjord] Inside a milky mint cartoon
barrel, camera behind the hero in a snow suit and bobble hat. Shiny faceted
ice blocks slide down the face ahead. Through the tube mouth, a big glossy
iceberg and snowy rounded mountains. Big soft snowflakes drift down. 16:9.

**1.6 Lava Tubes.** [S1 + S2 Lava Tubes] Inside a dark purple-blue cartoon
barrel by a volcano island, camera behind the hero. Beyond the tube, a round
volcano puffs smoke rings and orange lava rivers glow on dark rounded rocks.
Ahead, a bubbling patch of water is about to puff a big white steam cloud.
Coins here are cool silver-white so they stand out from the orange. 16:9.

---

## 2. Biome references

### 2.1 Skies (2:1 wide)
Pattern: "[S1 + S2 biome] A wide panoramic cartoon sky plate seen from sea
level, horizon on the lower third, calm open sea below. [detail]. 2:1."
- **Sunset Cove:** a big low sun, peach and pink gradient, puffy gold-lit
  clouds, a tiny palm island.
- **Coral Shallows:** bright blue sky, round fluffy clouds, a little green
  island with a lighthouse.
- **Bioluminescent Night:** a big friendly moon, swirls of
  stars, a soft purple glow at the horizon, sparkles on the sea.
- **Hurricane Alley:** swirling cartoon storm clouds, rain streaks in the
  distance, one zig-zag lightning bolt, a bright gap at the horizon.
- **Arctic Fjord:** pale blue sky, round snowy mountains on both sides, a
  glossy glacier, a few soft snowflakes.
- **Lava Tubes:** plum-to-orange dusk sky, a round volcano puffing smoke
  rings, glowing lava rivers, fluffy steam clouds.

### 2.2 Water swatches (1:1)
Pattern: "[S1 + S2 biome] A close-up of the face of a cartoon wave filling the
frame, showing the colour gradient from the glowing lip at the top to the
deep base, the flow lines, the foam shapes and the sparkles. 1:1."
Make one for each of the six biomes.

### 2.3 Signature moments (16:9)
- **Sunset Cove:** looking up from inside the barrel at the whole curling lip
  glowing gold like honey, droplets sparkling as they fall.
- **Coral Shallows:** looking down through the clear wave at rainbow coral
  and a school of little cartoon fish racing alongside the board.
- **Bioluminescent Night:** the hero carving a big S-turn, the board drawing a
  long glowing cyan ribbon on the dark wave.
- **Hurricane Alley:** a cartoon lightning flash lighting up the whole
  barrel, raindrops frozen as little bright streaks, the hero grinning.
- **Arctic Fjord:** a big iceberg wobbling and breaking off with a comic
  "ker-splash", a rounded ripple wave travelling up the face toward the hero.
- **Lava Tubes:** a steam vent puffing the hero high into the air, arms out,
  laughing, in front of the glowing volcano.

---

## 3. The wave (art pass 2, Sunset Cove)

[S1 + S2 Sunset Cove] on each. 16:9 unless stated.

- **3.1 The lip:** a close-up of the thick, rounded, curling lip from inside,
  a bright scalloped white-and-aqua edge glowing gold where the sun shines
  through, round droplets popping off it.
- **3.2 Close-out curtain:** from inside the barrel, a smooth glossy sheet of
  water pouring over and sealing the tube ahead, the inside dimming slightly
  and turning bluer.
- **3.3 The foam ball:** looking back at a big fluffy tumbling cloud of
  cartoon whitewater, like rolling soap suds, bubbles popping off the front.
- **3.4 Caught by the foam:** the screen filled with big round bubbles and
  white suds, the wave faintly visible through them, playful not scary.
- **3.5 Flow lines:** a close-up of the wave face with smooth white speed lines
  and little foam dashes flowing up and over the lip.
- **3.6 Rail spray:** a cartoon board carving, a playful fan of chunky round
  droplets arcing off the rail and falling.
- **3.7 Landing splash:** a board landing flat, a round "splash crown" of
  droplets bursting outward.
- **3.8 Wipeout splash:** a big comic splash with bubbles, the board flying
  up, the surfer's legs sticking out of the foam.
- **3.9 Light rays:** soft golden cartoon light rays shining through the lip.
- **3.10 Screen bubbles:** a gameplay view with a few big round bubbles
  floating at the screen edges and corners, the centre clear.
- **3.11 Sparkles:** a close-up of star-shaped glints twinkling on the sunny
  side of the wave.

---

## 4. Weather (art passes 3 and 6)

[S1 + S2 biome] on each. 16:9.
- **4.1 Sunset Cove haze:** a long view down the wave, the far end soft and
  pastel, fading into the peach sky.
- **4.2 Hurricane Alley rain:** short bright rain streaks hitting the wave,
  each making a tiny round ripple ring.
- **4.3 Arctic Fjord snow:** big soft snowflakes drifting down and vanishing
  into the water with a tiny sparkle.
- **4.4 Lava Tubes ash:** dark flecks and little orange sparks drifting through
  fluffy steam.
- **4.5 Bioluminescent Night glow:** twinkling cyan and mint plankton sparkles
  wherever small waves break on a calm navy sea.

---

## 5. The hero surfer (art pass 4)

**5.1 Hero anchor (make first, then always attach as a reference).**
A stylised 3D cartoon character turnaround sheet of one original hero surfer:
a cheerful, energetic, age-neutral young character with big expressive eyes,
a big friendly smile, rounded chunky proportions with the head about a
quarter of body height, messy sun-bleached hair, warm brown skin, wearing
bright turquoise board shorts with a yellow wave pattern and a white rash
vest. Shown standing in a relaxed pose from four angles (front,
three-quarter, side, back), evenly spaced on a plain light grey background.
Soft even studio lighting, clean toon shading, thin dark outlines. 3:2. No
text, no logos.

Lock these traits in every later surfer prompt: *"the same hero as the
reference image: cheerful young cartoon surfer, big eyes, big smile, chunky
rounded proportions, messy sun-bleached hair, warm brown skin."*

**5.2 Outfit sheets (four-view turnaround, 3:2, same background).**
"[locked traits] Turnaround sheet, front, three-quarter, side and back, plain
light grey background, soft even light. Wearing [outfit]."
- Sunset Cove and Coral Shallows: turquoise board shorts and white rash vest
  (the default).
- Bioluminescent Night: a navy wetsuit with glowing cyan stripes.
- Hurricane Alley: a bright yellow rain jacket over a wetsuit, hood down.
- Arctic Fjord: a puffy lavender snow-surf suit and a red bobble hat.
- Lava Tubes: an orange explorer wetsuit with big goggles on the forehead.

**5.3 Unlockable looks sheet.** [locked traits] A sheet showing the hero's
head and shoulders twelve times, each with a different unlockable: sunglasses,
bucket hat, flower crown, shark-fin hat, headband, star sunglasses, cap
backwards, snorkel mask, headphones, crab hat, pirate bandana, lei. 3:2.

**5.4 Expression sheet.** [locked traits] Six head close-ups in a row: happy,
determined, laughing after a landing, wide-eyed wow in mid-air, dizzy with
stars circling, and a silly "oops" face. 3:2.

**5.5 Mascot companion (optional).** A small round cartoon sidekick that
rides on the board's nose: [choose one] a little sea turtle with goggles, a
round pufferfish, or a seagull chick. Turnaround sheet, same style. 3:2.

---

## 6. Poses (art pass 5)

Every trick in `tricks.json`, every move in art direction 7.1, and one
slapstick wipeout per sim cause (`foam`, `landing`, `rock`, `coral`, `ice`,
`crash`). Pattern: "[S1 + S2 Sunset Cove] [locked traits, reference attached]
The hero on a colourful shortboard, [pose]. Side view, full body, clear,
exaggerated, readable cartoon pose. 3:2."

Riding:
- **6.1 Ride idle:** cruising with a happy little bob, knees bent, arms loose,
  smiling.
- **6.2 Carve up:** leaning into the wave, swooping up the face, one arm
  trailing in the water.
- **6.3 Carve down:** swooping down the face, crouched, pointing ahead.
- **6.4 Pump:** bouncing up and down on the board to gain speed, arms
  swinging.
- **6.5 Stall:** dragging a hand in the wave to slow down, leaning back.
- **6.6 Launch:** springing off the lip into the air, arms up, delighted face.

Tricks (in the air above the lip):
- **6.7 Spin:** twirling a full turn, hair flying, big grin.
- **6.8 Backflip:** upside down mid-flip, tucked, eyes wide with joy.
- **6.9 Rail Grab:** crouched, one hand grabbing the board's front edge.
- **6.10 Tail Grab:** knees up, one hand grabbing the tail.
- **6.11 Stalefish:** reaching behind the back leg to grab the board's edge,
  tongue out in concentration.

Landings:
- **6.12 Clean landing:** landing with a little squash, then striking a
  victory pose with a fist pump.
- **6.13 Heavy landing:** landing with a big wobble, arms windmilling, still
  standing.

Stunned:
- **6.14 Stunned:** riding along dizzy, little stars and tiny jellyfish
  circling the head, a goofy smile.

Wipeouts (slapstick, always ending with the hero popping up happy):
- **6.15 Foam:** swallowed by fluffy suds, only the feet and board sticking
  out, then popping up covered in bubbles like a beard.
- **6.16 Landing:** landing sideways, the board shooting out, the hero doing a
  belly flop with a giant splash.
- **6.17 Rock:** the board bonking a rock with a "boing", the hero
  somersaulting into the water, a seagull on the rock looking surprised.
- **6.18 Coral:** the board stopping on a coral bump, the hero flying forward
  like a superhero into the water.
- **6.19 Ice:** sliding onto an ice block and spinning around on their bottom
  before splashing in. [Arctic Fjord]
- **6.20 Crash:** bumping into the jet-ski rider; both splash in and pop up
  laughing. [Hurricane Alley]
- **6.21 Pop-up:** the hero bursting up out of the water with a grin and a
  thumbs-up, ready to go again.

---

## 7. Boards (art pass 4)

Pattern: "A stylised 3D cartoon product sheet of an original surfboard,
[shape], shown from the top, the bottom and the side, on a plain light grey
background, soft even light, glossy toy-like finish, thin outlines, no logos,
no text. 3:2."
- **7.1 Longboard:** long, wide and rounded, sunny yellow with a white
  stripe and one big fin.
- **7.2 Shortboard:** short and pointy, coral red with a white zig-zag and
  three fins.
- **7.3 Fish:** short and wide with a swallow tail, mint green with a cartoon
  fish-scale pattern and two fins.
- **7.4 Sticker sheet:** twelve fun round board stickers: a sun, a star, a
  shell, a wave, a smiling cloud, a palm tree, a crab, a pineapple, a
  lightning bolt, a snowflake, a volcano, a heart. 1:1.

---

## 8. Gameplay items (art pass 4)

All 17 items in the asset list. **Shape language:** coins round and bouncy,
hazards chunky and lumpy with a dark body and bright outline, power-ups star-
or gem-shaped and spinning. Pattern: "[S1] A stylised 3D cartoon game-object
sheet of [item], shown from three angles (front, three-quarter, side) on a
plain mid-grey background, soft even light. [detail]. 1:1. No text, no logos."

Then one **in context**: "[S1 + S2 biome] The [item] on the face of a cartoon
barrel wave ahead of the camera, easy to see at a glance. 16:9."

### Coins (round, shiny, bouncy)
- **8.1 Sand dollar (`dollar`):** a chunky, shiny gold sand dollar with a
  cute five-petal star pattern, bouncing gently. *Lava Tubes: silver-white.*
- **8.2 Pearl (`pearl`):** a big round glossy pearl with a pink-white shimmer
  and a star-shaped highlight. *Arctic Fjord: warm gold tint so it does not
  vanish against the ice.*
- **8.3 Wax bar (`wax`):** a round, chunky puck of surf wax with a swirl on
  top. *It clashes with the water in Sunset Cove, Coral Shallows and Hurricane
  Alley if it is cyan: make it hot pink or lime and check it against the colour
  script.*

### Hazards (silly obstacles; nothing scary)
- **8.4 Reef rock (`rock`):** a chunky, lumpy dark rock with a few cartoon
  barnacles, a white foam ring around it and sometimes a seagull standing on
  top. About 1.7 m wide. *Lava Tubes: cool blue outline, not orange.*
- **8.5 Coral head (`coral`):** a bulbous round coral boulder with stubby
  branches, in violet or white (orange coral clashes in Sunset Cove and Lava
  Tubes), a foam ring around it. About 1.7 m wide.
- **8.6 Kelp (`kelp`):** a wobbly clump of bouncy green kelp ribbons with
  round floats, swaying, a shiny slick ring around it.
- **8.7 Jellyfish (`jelly`, airborne):** a round, wobbly, translucent pink-
  violet jellyfish with a sleepy face and curly tentacles, bouncing through
  the air. Glows softly at night.
- **8.8 Ice chunk (`ice`):** a glossy, faceted ice block with a bright
  highlight and a darker blue core, sliding down the face. *Arctic Fjord:
  strong dark-blue outline so it stands out from the pale water.*
- **8.9 Jet ski (`jetski`):** a chunky cartoon jet ski with a goofy rider in a
  yellow raincoat and a big helmet, waving, a big white wake behind. *Lava
  Tubes: white and teal hull.*
- **8.10 Other surfer (`surfer`):** a different, friendly cartoon surfer in a
  purple rash vest with a big afro, wobbling across the line and shouting
  "sorry!", with a spray trail.

### Events
- **8.11 Wind gust (`gust`):** [S2 Hurricane Alley] swirly white cartoon wind
  lines and a band of ruffled water sweeping across the wave face. 16:9.
- **8.12 Iceberg (`berg`):** [S2 Arctic Fjord] a big glossy iceberg with
  rounded edges, wobbling, a crack zig-zagging down it. Sheet plus context.
- **8.13 Lightning (`bolt`):** [S2 Hurricane Alley] cartoon clouds flickering
  over the barrel, then a chunky zig-zag yellow lightning bolt. Two images:
  warning and strike.
- **8.14 Steam vent (`vent`):** [S2 Lava Tubes] a bubbling "bloop bloop" patch
  of water, then a big puffy white steam cloud shooting up. Two images.

### Power-ups (star or gem shapes, spinning, with a glow)
- **8.15 Hydro-foil (`foil`):** a shiny blue cartoon hydrofoil fin inside a
  spinning diamond-shaped bubble with sparkles. *Bioluminescent Night: white-
  blue with a strong outline so it separates from the cyan glow.*
- **8.16 Pelican magnet (`magnet`):** a cute round cartoon pelican holding a
  big pink horseshoe magnet in its beak, flapping in a spinning star-shaped
  bubble.
- **8.17 Nitro (`nitro`):** a chunky orange spray can with a rocket-fin
  bottom and a star on the side, inside a spinning gem-shaped bubble. *Sunset
  Cove: bright white outline and a darker core so it pops against the gold.*

---

## 9. Effects (art pass 6)

[S1 + S2 biome] on each, 16:9, the hero in frame where it applies.
- **9.1 Coin pickup:** a sand dollar popping into a burst of gold stars and a
  "+1" sparkle.
- **9.2 Pearl pickup:** a pearl popping into pink-white shimmer rings.
- **9.3 Foil ride:** the board lifted on a little blue fin, gliding above the
  water with a neat bow wave.
- **9.4 Magnet:** gold coins zooming toward the board with whoosh trails.
- **9.5 Boost:** speed lines, a rainbow spray trail and a big grin.
- **9.6 Stun:** dizzy stars circling the hero's head.
- **9.7 Lightning flash:** [Hurricane Alley] the barrel lit up bright by a
  cartoon bolt. Also a gentle version for the reduced-flash setting.
- **9.8 Gust:** the hero leaning into swirly wind lines, hair and spray
  blowing sideways.
- **9.9 Berg ripple:** a rounded ripple wave racing up the face after the
  iceberg splash. [Arctic Fjord]
- **9.10 Vent launch:** the hero popped high on a puffy steam cloud. [Lava
  Tubes]
- **9.11 Glow trail:** a cyan glow ribbon fading behind the board. [Night]
- **9.12 Trick toast moment:** the hero landing a trick with a burst of
  confetti-like spray stars.
- **9.13 Level complete:** the hero riding out of the barrel into the sun,
  arms up, confetti of droplets and stars.

---

## 10. Textures and painted details

Pattern: "A seamless tileable stylised hand-painted texture, viewed straight
down, of [surface], filling the frame edge to edge, flat even light, simple
shapes and soft colours suited to a cartoon 3D game. 1:1. No text."
- **10.1 Cartoon foam:** white scalloped foam shapes and round bubbles on aqua.
- **10.2 Flow lines:** smooth white speed lines and dashes on teal.
- **10.3 Sparkles:** a scatter of small star-shaped glints on black (for a
  mask).
- **10.4 Rock:** chunky painted dark rock with simple cracks and barnacles.
- **10.5 Coral reef bed:** a colourful cartoon coral reef seen from above.
- **10.6 Sand:** soft painted golden sand with a few shells.
- **10.7 Black sand:** soft painted dark volcanic sand with pebbles.
- **10.8 Lava crust:** rounded dark rock plates with glowing orange cracks.
- **10.9 Ice:** glossy painted ice with simple white highlights.
- **10.10 Snow:** soft painted snow with gentle blue shadows.
- **10.11 Board patterns:** four simple repeating patterns: stripes, stars,
  waves, hibiscus flowers.
- **10.12 Light ramps:** a horizontal strip of six soft three-step
  shadow-to-light gradients, one per biome palette (for the toon shader).

---

## 11. Interface (art pass 8)

Use these as mood and layout references, then build the real screens in UI
Toolkit from the tokens. Prefix S3. 16:9 landscape.
- **11.1 In-run HUD:** [S1 + S2 Sunset Cove behind] A gameplay screen inside
  a cartoon barrel. Top centre, a chunky rounded meter with a little surfer
  icon ahead of a foam icon, in green. Under it, a big score "12,480". Top
  right, a gold coin pill "245" and a blue chip with a fin icon. Top left, a
  round pause button. A cyan toast with a trick icon and "Rail Grab!" at 30%
  height. Centre and bottom clear.
- **11.2 Home screen:** see 0.1.
- **11.3 Level select:** a beach-themed map with five islands along a dotted
  path, each a cartoon biome (golden beach, rainbow reef, glowing night bay,
  stormy point, snowy fjord) with up to three stars under it, and a sixth
  volcano island with a "Bonus" ribbon. A padlock on the locked islands.
- **11.4 Board shop:** three chunky board cards side by side, each with the
  board, three rows of speed, turn and landing stars, and a yellow price button
  with a coin icon.
- **11.5 Trick book:** five big trick cards, each with a cartoon pose
  picture, a trick icon, the name ("Spin", "Rail Grab", "Tail Grab",
  "Backflip", "Stalefish") and a star value. Locked cards show a padlock and a
  level number.
- **11.6 Results screen:** a big card with three stars popping in, the
  hero's victory pose, a coin count, and a giant yellow "Play again" button. Two
  equal-size smaller buttons: "2× coins" with a TV icon and "No thanks".
- **11.7 Settings:** big toggles with icons: sound, music, vibration, "calm
  mode" (fewer flashes and softer motion), screen shake, outline strength,
  graphics quality (three icons).
- **11.8 Tutorial prompt:** a cartoon hand icon swiping up with an arrow and
  "Swipe up!" in a rounded plate, over gameplay.
- **11.9 Loading screen:** the hero waxing the board on the beach with a
  sunset behind, a chunky wave-shaped progress bar.

### 11.10 Icon set (1:1, one per prompt)
Pattern: "A single chunky rounded game icon on a 24 px grid, 2.5 px white
rounded stroke, on a plain deep ocean-blue (#0E3A5C) background, centred with
generous padding, flat and friendly, no text." Also make a filled, coloured
variant for active states.
- Coins: sand dollar, pearl, wax puck.
- Hazards: rock, coral, kelp, jellyfish, ice block, jet ski, other surfer.
- Events: wind swirl, iceberg, lightning bolt, steam puff.
- Power-ups: fin (foil), pelican with magnet, rocket spray can (nitro).
- Tricks: spinning arrow around a board, looping arrow, hand on rail, hand on
  tail, hand behind leg.
- Interface: pause, gear, coin stack, padlock, trophy, shop bag, back arrow,
  replay, sound on and off, vibration, star.

---

## 12. Store and Play Games art

### 12.1 App icon (512 × 512, can ship after clean-up)
Make three variants, test at 48 px and in a circle crop:
- **A. Hero in the curl:** [S1] The cheerful hero surfer's face and
  shoulders, big smile, riding inside a glossy curling aqua wave that wraps
  around them, golden sun glow behind. Bold and simple, fills the square. No
  text, no border, no rounded corners. 1:1.
- **B. The wave:** a single glossy cartoon curl of aqua water with a gold
  glowing lip and sparkles, forming a round spiral that fills the square.
- **C. Board and wave:** a colourful surfboard bursting out of a cartoon
  splash, the wave curling behind.

### 12.2 Feature graphic (1024 × 500): composition reference only
Upload an engine capture, not this image. "[S1 + S2 Sunset Cove] A wide view
inside a cartoon barrel wave, the hero surfer in the right third waving, the
glowing gold lip on the left, the centre simple, room for 'Surf Run' in the
upper left. 1024 × 500."

### 12.3 Screenshot planning (composition reference only)
Use key frames 1.1 to 1.6 to plan the eight shots in the store listing, then
capture each in the engine from a recorded replay. Shot 2 uses the Tail Grab
pose (6.10); shots 7 and 8 use 11.4 and 11.6.

### 12.4 Achievement icons (18, 512 × 512)
Play Games crops to a circle; keep the subject inside the centre 80%. Pattern:
"[S1] A round cartoon badge icon, one bold centred subject on a deep
ocean-blue background with a chunky sunny-yellow ring, reads at 64 px, no
text. The subject is [subject]. 1:1."

| Achievement | Subject |
| --- | --- |
| First Wave | a tiny hero surfer inside a small golden wave |
| Round and Round | a board spinning with a swirly trail |
| Tail End | a cartoon hand grabbing a board's tail |
| Pocket Change | three shiny gold sand dollars stacked |
| New Stick | a shiny new surfboard with a bow on it |
| Coral Crossing | a bulbous violet coral with a little fish |
| Night Glow | a glowing cyan wave curl under a moon |
| Eye of the Storm | a zig-zag lightning bolt in a swirly cloud |
| Cold Water | a shiny ice block with a snowflake |
| Into the Fire | a round volcano puffing a steam cloud |
| Heels Over Head | the hero upside down in a backflip, grinning |
| Behind the Back | the hero doing a stalefish grab |
| Chain Reaction | three linked cyan stars |
| String of Pearls | a curved line of five pearls |
| Pearl Diver | a big pearl in an open shell |
| Quiver | three boards (long, short, fish) fanned out |
| Long Haul | a long golden wave stretching to the horizon |
| Seasoned | a happy, sticker-covered old board |

Achievement names are provisional until the tuning freeze; re-check
`achievements.json` before making the finals.

---

## What each section feeds

| Section | Art pass | Owner (art direction 16) |
| --- | --- | --- |
| 0, 1, 2 | 0: style frame, biome guides, key frames | Art lead |
| 3, 4 | 2 and 3: water, lighting, weather | Technical artist, lighting artist |
| 5, 7, 8, 10 | 4: models and materials | Contracted art |
| 6 | 5: animation | Contracted animation |
| 9 | 6: effects | Effects artist |
| 11 | 8: interface | Interface designer |
| 12 | 10: marketing (icon, achievements; captures in engine) | Art lead |
