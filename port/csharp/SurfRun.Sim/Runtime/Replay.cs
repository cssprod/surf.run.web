// Input recording and golden replays (spec section 10; web: sim/src/replay.ts).
using System;
using System.Collections.Generic;

namespace SurfRun.Sim
{
    /// <summary>Run-length frame: [carve x100, spin, flags (bit 0 stall, bits 1-2 grab), tick count].</summary>
    public struct Frame
    {
        public int carve100, spin, flags, count;

        public Frame(int carve100, int spin, int flags, int count)
        {
            this.carve100 = carve100; this.spin = spin; this.flags = flags; this.count = count;
        }
    }

    public sealed class Checkpoint
    {
        public int tick, coins;
        public double s, v, theta, gap, points;
        public string mode;
    }

    public sealed class ReplayExpect
    {
        public int ticks, coins;
        public double s, score;
        public string mode, cause;
    }

    public sealed class Replay
    {
        public int version = 2;
        public string level;
        /// <summary>Endless mode course seed; null for level replays.</summary>
        public uint? seed;
        public Tuning tuning;
        public List<Frame> frames = new List<Frame>();
        public string name, about;
        public List<Checkpoint> checkpoints = new List<Checkpoint>();
        public ReplayExpect expect;

        public static Replay Load(string text)
        {
            var d = Json.Obj(Json.Parse(text), "replay");
            int version = (int)Json.Num(d, "version");
            if (version != 2) throw new FormatException("replay version " + version + " is not supported");
            var r = new Replay
            {
                version = version,
                level = Json.Str(d, "level"),
                tuning = Tuning.FromJson(d["tuning"]),
                name = Json.OptStr(d, "name"),
                about = Json.OptStr(d, "about"),
            };
            double? seed = Json.OptNum(d, "seed");
            if (seed.HasValue) r.seed = (uint)seed.Value;
            foreach (var f in Json.Arr(d["frames"], "frames"))
            {
                var a = Json.Arr(f, "frame");
                r.frames.Add(new Frame((int)Json.Num(a[0], "carve"), (int)Json.Num(a[1], "spin"), (int)Json.Num(a[2], "flags"), (int)Json.Num(a[3], "count")));
            }
            if (d.TryGetValue("checkpoints", out var cps) && cps != null)
            {
                foreach (var o in Json.Arr(cps, "checkpoints"))
                {
                    var c = Json.Obj(o, "checkpoint");
                    r.checkpoints.Add(new Checkpoint
                    {
                        tick = (int)Json.Num(c, "tick"), s = Json.Num(c, "s"), v = Json.Num(c, "v"), theta = Json.Num(c, "theta"),
                        gap = Json.Num(c, "gap"), points = Json.Num(c, "points"), coins = (int)Json.Num(c, "coins"), mode = Json.Str(c, "mode"),
                    });
                }
            }
            var e = Json.Obj(d["expect"], "expect");
            r.expect = new ReplayExpect
            {
                ticks = (int)Json.Num(e, "ticks"), s = Json.Num(e, "s"), score = Json.Num(e, "score"),
                coins = (int)Json.Num(e, "coins"), mode = Json.Str(e, "mode"), cause = Json.Str(e, "cause"),
            };
            return r;
        }
    }

    public static class Replays
    {
        /// <summary>Snap input to the values a replay can store. Always step with the result.</summary>
        public static SimInput Quantize(SimInput i)
        {
            double c = Simulation.Round(Math.Max(-1, Math.Min(1, i.carve)) * 100) / 100;
            return new SimInput(
                c == 0 ? 0 : c, // also turns -0 into 0
                i.stall,
                i.spin > 0 ? 1 : i.spin < 0 ? -1 : 0,
                i.grab >= 1 && i.grab <= 3 ? i.grab : 0);
        }

        public static IEnumerable<SimInput> Decode(IEnumerable<Frame> frames)
        {
            foreach (var f in frames)
            {
                var inp = new SimInput(f.carve100 / 100.0, (f.flags & 1) != 0, f.spin, f.flags >> 1);
                for (int k = 0; k < f.count; k++) yield return inp;
            }
        }

        /// <summary>Steps a replay, calling onTick after every step (for checkpoints).</summary>
        public static SimState Run(Simulation sim, Replay r, Course course, Action<SimState> onTick = null)
        {
            var st = Simulation.CreateState(course, r.tuning);
            foreach (var inp in Decode(r.frames))
            {
                st = sim.Step(st, inp, r.tuning, course);
                onTick?.Invoke(st);
            }
            return st;
        }

        /// <summary>Pass rule from spec section 10: exact ticks, coins, mode, cause, score; s within 1e-6.</summary>
        public static bool Matches(Replay r, SimState end)
        {
            var e = r.expect;
            return end.tick == e.ticks && Math.Abs(end.s - e.s) <= 1e-6 && Simulation.Score(end) == e.score &&
                end.coins == e.coins && Names.Of(end.mode) == e.mode && Names.Of(end.cause) == e.cause;
        }
    }

    /// <summary>Records quantized input as run-length frames, in the web format.</summary>
    public sealed class Recorder
    {
        public readonly List<Frame> Frames = new List<Frame>();

        public void Push(SimInput i)
        {
            int c = (int)Simulation.Round(i.carve * 100);
            int f = (i.stall ? 1 : 0) | (i.grab << 1);
            int n = Frames.Count;
            if (n > 0 && Frames[n - 1].carve100 == c && Frames[n - 1].spin == i.spin && Frames[n - 1].flags == f)
            {
                var last = Frames[n - 1];
                last.count += 1;
                Frames[n - 1] = last;
            }
            else Frames.Add(new Frame(c, i.spin, f, 1));
        }
    }
}
