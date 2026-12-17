// C# port of handoff/sim-spec.md (reference: sim/src/index.ts in the web repo).
// Plain C#, no engine types, double throughout. Keep every formula's operation
// order as written: replays must match bit for bit.
using System;
using System.Collections.Generic;
using System.Linq;

namespace SurfRun.Sim
{
    public enum Mode { Ride, Air, Wiped, Done }
    public enum WipeCause { None, Foam, Landing, Rock, Coral, Ice, Crash }
    public enum SimEvent { None, Launch, Land, Wipe, Finish }

    public static class Names
    {
        /// <summary>The lowercase strings used in replays and the spec.</summary>
        public static string Of(Mode m) => m switch { Mode.Ride => "ride", Mode.Air => "air", Mode.Wiped => "wiped", _ => "done" };

        public static string Of(WipeCause c) => c switch
        {
            WipeCause.None => "", WipeCause.Foam => "foam", WipeCause.Landing => "landing", WipeCause.Rock => "rock",
            WipeCause.Coral => "coral", WipeCause.Ice => "ice", _ => "crash",
        };
    }

    /// <summary>One tick of player input. Quantize before stepping.</summary>
    public struct SimInput
    {
        public double carve;
        public bool stall;
        public int spin;
        public int grab;

        public static readonly SimInput None = default;

        public SimInput(double carve, bool stall, int spin, int grab)
        {
            this.carve = carve; this.stall = stall; this.spin = spin; this.grab = grab;
        }
    }

    public sealed class SimState
    {
        public int tick;
        public Mode mode;
        public WipeCause cause;
        public SimEvent @event;
        /// <summary>Indices into course.items touched on this tick.</summary>
        public int[] hits = NoHits;
        public double s, v, theta, gap;
        public int seg, nextItem;
        public double airH, airVy, spin, flip;
        public int grab, grabTicks;
        public double points;
        public int coins;
        public int combo;
        public double comboT;
        public int bestCombo;
        public double lastTrick;
        public string lastLabel = "";
        public double stunT, foilT, magnetT, nitroT;
        public double gustPush, gustEnd, landTheta;

        public static readonly int[] NoHits = new int[0];

        public SimState Clone() => (SimState)MemberwiseClone();
    }

    /// <summary>The game rules. Holds the trick book; everything else is passed to Step.</summary>
    public sealed class Simulation
    {
        public readonly Tricks Tricks;

        public Simulation(Tricks tricks) { Tricks = tricks; }

        private const double DEG = Math.PI / 180;

        // --- helpers -------------------------------------------------------------
        /// <summary>JavaScript Math.round: floor(x + 0.5). Never Math.Round (banker's rounding).</summary>
        public static double Round(double x) => Math.Floor(x + 0.5);

        public static double Clamp(double x, double lo, double hi) => x < lo ? lo : x > hi ? hi : x;

        private static double OffUpright(double deg)
        {
            double m = Math.Abs(deg) % 360;
            return Math.Min(m, 360 - m);
        }

        public static Tuning ApplyBoard(Tuning t, Board b)
        {
            var r = t.Clone();
            r.turnRateDeg = t.turnRateDeg * b.turn;
            r.landToleranceDeg = t.landToleranceDeg * b.land;
            r.flatBonus = t.flatBonus + b.flat;
            return r;
        }

        public int PlayerLevel(double xp) => 1 + (int)Math.Floor(Math.Sqrt(Math.Max(0, xp) / Tricks.xpPerLevel));

        public double XpForLevel(int level) => Tricks.xpPerLevel * (level - 1) * (level - 1);

        public static double Score(SimState st) => Math.Floor(st.s) + Math.Floor(st.points);

        public static double ComboMult(int combo, Tuning t) => combo <= 0 ? 1 : Math.Min(t.comboMax, 1 + t.comboStep * (combo - 1));

        // --- courses -------------------------------------------------------------
        private static Biome BiomeOf(LevelData d) => new Biome { name = d.name, sky = d.sky, water = d.water, dark = d.dark };

        private static double AddChunk(Chunk c, int biome, double s, double speedAdd, List<Seg> segs, List<Item> items, Tuning t)
        {
            var co = c.closeOut != null && c.closeOut.Length == 2 ? c.closeOut : null;
            segs.Add(new Seg
            {
                id = c.id, biome = biome, s0 = s, s1 = s + c.length,
                waveSpeed = (c.waveSpeed ?? t.waveSpeed) + speedAdd, radius = c.radius ?? t.barrelRadius,
                close0 = co != null ? s + co[0] : -1, close1 = co != null ? s + co[1] : -1,
            });
            foreach (var it in c.items) items.Add(it.WithS(s + it.s));
            return s + c.length;
        }

        public static Course CompileLevel(LevelData d, Tuning t)
        {
            var segs = new List<Seg>();
            var items = new List<Item>();
            double s = 0;
            foreach (var c in d.chunks) s = AddChunk(c, 0, s, 0, segs, items, t);
            return new Course
            {
                id = d.id, length = s, segs = segs,
                items = items.OrderBy(i => i.s).ToList(), // stable, unlike List.Sort
                biomes = new List<Biome> { BiomeOf(d) },
            };
        }

        /// <summary>Endless mode course (spec section 9). levels = campaign.json endlessPool, in order.</summary>
        public static Course BuildEndless(IList<LevelData> levels, uint seed, Tuning t, double total = 30000)
        {
            var rand = new Rng(seed);
            var segs = new List<Seg>();
            var items = new List<Item>();
            double s = 0;
            int prev = -1;
            for (int n = 0; s < total; n++)
            {
                int b = (int)Math.Floor(rand.Next() * levels.Count);
                if (b == prev) b = (b + 1) % levels.Count;
                prev = b;
                var pool = levels[b].chunks.Where(c => c.Weight > 0).ToList();
                double sum = 0;
                foreach (var c in pool) sum = sum + c.Weight;
                double speedAdd = n * t.endlessSpeedRamp;
                double baseSpeed = pool.Count > 0 ? (pool[0].waveSpeed ?? t.waveSpeed) : t.waveSpeed;
                var transition = new Chunk { id = "transition-" + n, length = 80, waveSpeed = baseSpeed };
                foreach (var x in new double[] { 20, 30, 40, 50, 60 }) transition.items.Add(new Item { t = "dollar", s = x, th = 40 });
                s = AddChunk(transition, b, s, speedAdd, segs, items, t);
                double end = s + t.endlessBiomeLength;
                while (s < end && pool.Count > 0)
                {
                    double r = rand.Next() * sum;
                    var c = pool[0];
                    foreach (var p in pool) { r -= p.Weight; if (r <= 0) { c = p; break; } }
                    var copy = new Chunk
                    {
                        id = c.id, length = c.length, waveSpeed = c.waveSpeed, radius = c.radius, closeOut = c.closeOut, weight = c.weight,
                        items = c.items.Where(it => it.t != "prompt").ToList(),
                    };
                    s = AddChunk(copy, b, s, speedAdd, segs, items, t);
                }
            }
            return new Course
            {
                id = "endless", length = s, segs = segs,
                items = items.OrderBy(i => i.s).ToList(),
                biomes = levels.Select(BiomeOf).ToList(),
            };
        }

        /// <summary>Where a moving hazard is on the wall at a given tick (degrees).</summary>
        public static double ItemTheta(Item it, int tick, Tuning t)
        {
            double time = tick / t.tickHz;
            double lip = t.lipAngleDeg;
            if (it.t == "ice") return (((it.th - t.iceDriftDeg * time) % lip) + lip) % lip;
            if (it.t == "jetski" || it.t == "surfer")
            {
                bool jet = it.t == "jetski";
                double ph = time / (jet ? t.jetskiPeriod : t.surferPeriod) + it.s * 0.013;
                double tri = 4 * Math.Abs(ph - Math.Floor(ph + 0.5)) - 1;
                return Clamp(it.th + (jet ? t.jetskiAmpDeg : t.surferAmpDeg) * tri, 0, lip - 5);
            }
            return it.th;
        }

        // --- state ---------------------------------------------------------------
        public static SimState CreateState(Course c, Tuning t)
        {
            double wave = c.segs.Count > 0 ? c.segs[0].waveSpeed : t.waveSpeed;
            return new SimState { mode = Mode.Ride, s = 0, v = wave + t.startLead, theta = 0, gap = t.startGap };
        }

        private static void Wipe(SimState st, WipeCause cause)
        {
            st.mode = Mode.Wiped;
            st.cause = cause;
            st.@event = SimEvent.Wipe;
        }

        private static void Launch(SimState st, double vy, double landTheta)
        {
            st.mode = Mode.Air;
            st.@event = SimEvent.Launch;
            st.airH = 0;
            st.airVy = vy;
            st.landTheta = landTheta;
            st.spin = 0; st.flip = 0; st.grab = 0; st.grabTicks = 0;
        }

        private void Land(SimState st, Tuning t)
        {
            double dt = 1 / t.tickHz;
            double off = Math.Max(OffUpright(st.spin), OffUpright(st.flip));
            st.airH = 0;
            st.airVy = 0;
            if (off > t.landToleranceDeg)
            {
                Wipe(st, WipeCause.Landing);
                return;
            }
            double turns = Round(Math.Abs(st.spin) / 360);
            double flips = Round(Math.Abs(st.flip) / 360);
            TrickDef grab = st.grab > 0 && st.grab <= Tricks.grabs.Length && st.grabTicks >= t.grabMinTicks ? Tricks.grabs[st.grab - 1] : null;
            double pts = turns * Tricks.spin.score + flips * Tricks.flip.score;
            if (grab != null) pts += st.grabTicks * dt * t.grabScorePerSec * grab.mult;
            var names = new List<string>();
            if (turns > 0) names.Add((turns * 360) + " " + Tricks.spin.name);
            if (flips > 0) names.Add(flips > 1 ? flips + "x " + Tricks.flip.name : Tricks.flip.name);
            if (grab != null) names.Add(grab.name);
            if (pts > 0)
            {
                if (off <= t.perfectLandDeg)
                {
                    pts += t.landBonus;
                    names.Insert(0, "Clean");
                }
                st.combo += 1;
                st.comboT = t.comboTime;
                st.bestCombo = Math.Max(st.bestCombo, st.combo);
                pts *= ComboMult(st.combo, t);
                st.points += pts;
            }
            st.lastTrick = pts;
            st.lastLabel = string.Join(" + ", names);
            st.v += t.landBoost;
            st.theta = st.landTheta;
            st.spin = 0;
            st.flip = 0;
            st.grab = 0;
            st.grabTicks = 0;
            st.mode = Mode.Ride;
            st.@event = SimEvent.Land;
        }

        /// <summary>Apply one item the surfer has just passed. Returns true if it was touched.</summary>
        private static bool Touch(SimState st, Item it, Tuning t)
        {
            bool Near(double half) => st.mode == Mode.Ride && Math.Abs(st.theta - it.th) <= half;
            bool Pick() => st.magnetT > 0 || (it.air ? st.mode == Mode.Air : Near(t.pickupHalfWidthDeg));
            switch (it.t)
            {
                case "dollar": if (!Pick()) return false; st.coins += 1; return true;
                case "pearl": if (!Pick()) return false; st.coins += (int)t.pearlValue; return true;
                case "wax":
                    if (!Pick()) return false;
                    if (st.combo > 0) st.comboT = Math.Min(t.comboTimeMax, st.comboT + t.waxTime);
                    return true;
                case "foil": if (!Pick()) return false; st.foilT = t.foilTime; return true;
                case "magnet": if (!Pick()) return false; st.magnetT = t.magnetTime; return true;
                case "nitro": if (!Pick()) return false; st.nitroT = t.nitroTime; return true;
                case "rock":
                case "coral":
                    if (st.foilT > 0 || !Near(t.rockHalfWidthDeg)) return false;
                    Wipe(st, it.t == "rock" ? WipeCause.Rock : WipeCause.Coral);
                    return true;
                case "kelp":
                    if (st.foilT > 0 || !Near(t.kelpHalfWidthDeg)) return false;
                    st.v -= t.kelpSlow;
                    return true;
                case "ice":
                case "jetski":
                case "surfer":
                {
                    double half = it.t == "ice" ? t.iceHalfWidthDeg : t.crashHalfWidthDeg;
                    if (st.mode != Mode.Ride || Math.Abs(st.theta - ItemTheta(it, st.tick, t)) > half) return false;
                    Wipe(st, it.t == "ice" ? WipeCause.Ice : WipeCause.Crash);
                    return true;
                }
                case "gust":
                    st.gustPush = it.push ?? t.gustPushDeg;
                    st.gustEnd = it.s + (it.len ?? t.gustLen);
                    return true;
                case "berg":
                    st.gustPush = it.push ?? t.bergPushDeg;
                    st.gustEnd = it.s + (it.len ?? t.bergLen);
                    return true;
                case "bolt":
                    if (st.mode == Mode.Ride && st.theta >= t.boltMinThetaDeg) st.nitroT = Math.Max(st.nitroT, t.boltTime);
                    return true;
                case "vent":
                    if (!Near(t.ventHalfWidthDeg)) return false;
                    Launch(st, t.ventVy, st.theta);
                    return true;
                case "jelly":
                    if (st.mode != Mode.Air) return false;
                    st.stunT = t.stunTime;
                    return true;
                default: return false;
            }
        }

        private bool Unlocked(TrickDef d, Tuning t) => d.level <= t.trickLevel;

        /// <summary>Advance one fixed tick. Pure: returns a new state, never mutates prev.</summary>
        public SimState Step(SimState prev, SimInput rawInput, Tuning t, Course c)
        {
            if (prev.mode == Mode.Wiped || prev.mode == Mode.Done)
            {
                if (prev.@event == SimEvent.None && prev.hits.Length == 0) return prev;
                var q = prev.Clone();
                q.@event = SimEvent.None;
                q.hits = SimState.NoHits;
                return q;
            }
            var st = prev.Clone();
            st.@event = SimEvent.None;
            st.hits = SimState.NoHits;
            st.tick = prev.tick + 1;
            double dt = 1 / t.tickHz;
            double lip = t.lipAngleDeg;

            // 0. Current segment, wave speed (faster inside a close-out), timers, stun.
            while (st.seg < c.segs.Count - 1 && st.s >= c.segs[st.seg].s1) st.seg += 1;
            var seg = c.segs[st.seg];
            bool closing = st.s >= seg.close0 && st.s < seg.close1;
            double wave = seg.waveSpeed * (closing ? t.closeOutSpeedMul : 1);
            var input = st.stunT > 0 ? SimInput.None : rawInput;
            st.stunT = Math.Max(0, st.stunT - dt);
            st.foilT = Math.Max(0, st.foilT - dt);
            st.magnetT = Math.Max(0, st.magnetT - dt);
            st.nitroT = Math.Max(0, st.nitroT - dt);
            double carve = Clamp(input.carve, -1, 1);

            if (st.mode == Mode.Ride)
            {
                // 1. Carve against the wave's push toward the trough.
                double turn = t.turnRateDeg / (1 + t.turnSpeedFalloff * st.v);
                double th0 = st.theta;
                double gust = st.s < st.gustEnd ? st.gustPush : 0;
                double th = Clamp(th0 + (carve * turn - t.wavePushDeg + gust) * dt, 0, lip);
                st.theta = th;
                // 2. Gravity along the wall: climbing costs speed, dropping pays more back.
                double dh = seg.radius * (Fdlibm.Cos(th0 * DEG) - Fdlibm.Cos(th * DEG));
                st.v -= (dh > 0 ? t.climbCost : t.dropGain) * dh;
                // 3. Speed settles toward a cruise speed that is higher on a high line.
                double cruise = wave + t.cruiseOffset + t.highLineBonus * (th / lip) + t.flatBonus * (1 - th / lip);
                st.v += (cruise - st.v) * t.speedRelax * dt;
                // 4. Stall, nitro, speed limits.
                double floor = wave + t.stallFloorOffset;
                if (input.stall && st.v > floor) st.v = Math.Max(floor, st.v - t.stallRate * dt);
                if (st.nitroT > 0) st.v = Math.Max(st.v, wave + t.nitroBoost);
                st.v = Clamp(st.v, wave + t.minSpeedOffset, wave + t.maxSpeedOffset);
                // 5. Trick chain timer.
                if (st.combo > 0)
                {
                    st.comboT -= dt;
                    if (st.comboT <= 0) { st.combo = 0; st.comboT = 0; }
                }
                // 6. Lip launch (the lip is shut inside a close-out).
                if (!closing && th >= lip && carve > 0 && st.v >= wave + t.launchMinOffset)
                {
                    Launch(st, t.launchVy + t.launchVyPerSpeed * (st.v - (wave + t.launchMinOffset)), t.landThetaDeg);
                }
            }
            else
            {
                // Air: ballistic arc off the face; spin, backflip, grab; land or wipe out.
                st.airVy -= t.airGravity * dt;
                st.airH += st.airVy * dt;
                st.spin += Clamp(input.spin, -1, 1) * t.spinRateDeg * dt;
                if (carve < 0 && Unlocked(Tricks.flip, t)) st.flip += -carve * t.flipRateDeg * dt;
                if (input.grab > 0 && input.grab <= Tricks.grabs.Length && Unlocked(Tricks.grabs[input.grab - 1], t))
                {
                    if (st.grab == 0) st.grab = input.grab;
                    if (input.grab == st.grab) st.grabTicks += 1;
                }
                if (st.airH <= 0)
                {
                    Land(st, t);
                    if (st.mode == Mode.Wiped) return st;
                }
            }

            // 7. Advance along the wave; the foam ball follows at wave speed.
            st.s += st.v * dt;
            st.gap = Math.Min(t.maxGap, st.gap + (st.v - wave) * dt);
            if (st.gap < t.barrelBonusGap) st.points += t.barrelBonusPerSec * dt;

            // 8. Items passed this tick, in order.
            List<int> hits = null;
            while (st.nextItem < c.items.Count && c.items[st.nextItem].s <= st.s)
            {
                int i = st.nextItem++;
                if (Touch(st, c.items[i], t)) (hits ??= new List<int>()).Add(i);
                if (st.mode == Mode.Wiped) break;
            }
            if (hits != null) st.hits = hits.ToArray();
            if (st.mode == Mode.Wiped) return st;

            // 9. Caught by the foam ball, or reached the end of the level.
            if (st.gap <= 0)
            {
                st.gap = 0;
                Wipe(st, WipeCause.Foam);
            }
            else if (st.s >= c.length)
            {
                st.mode = Mode.Done;
                st.@event = SimEvent.Finish;
            }
            return st;
        }
    }

    /// <summary>Seeded generator (mulberry32). The only source of randomness in the sim.</summary>
    public sealed class Rng
    {
        private uint a;

        public Rng(uint seed) { a = seed; }

        public double Next()
        {
            unchecked
            {
                a = a + 0x6D2B79F5u;
                uint x = a;
                x = (x ^ (x >> 15)) * (x | 1u);
                x ^= x + (x ^ (x >> 7)) * (x | 61u);
                return (x ^ (x >> 14)) / 4294967296.0;
            }
        }
    }
}
