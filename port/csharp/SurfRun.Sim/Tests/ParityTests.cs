// Parity tests for the C# port. They read only the handoff package, so they
// test what the Unity build receives. Run headless with `npm run port`, or in
// the Unity Test Framework (set SURFRUN_HANDOFF or copy handoff/ next to the project).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using NUnit.Framework;

namespace SurfRun.Sim.Tests
{
    public static class Handoff
    {
        private static string root;

        /// <summary>The handoff folder: $SURFRUN_HANDOFF, or the nearest ancestor folder that has handoff/MANIFEST.json.</summary>
        public static string Root
        {
            get
            {
                if (root != null) return root;
                var env = Environment.GetEnvironmentVariable("SURFRUN_HANDOFF");
                if (!string.IsNullOrEmpty(env)) return root = env;
                foreach (var start in new[] { TestContext.CurrentContext.TestDirectory, Directory.GetCurrentDirectory() })
                {
                    for (var d = new DirectoryInfo(start); d != null; d = d.Parent)
                    {
                        var p = Path.Combine(d.FullName, "handoff");
                        if (File.Exists(Path.Combine(p, "MANIFEST.json"))) return root = p;
                    }
                }
                throw new DirectoryNotFoundException("handoff/ not found; set SURFRUN_HANDOFF");
            }
        }

        public static string Read(string rel) => File.ReadAllText(Path.Combine(Root, rel));

        private static GameData data;
        public static GameData Data => data ??= GameData.Load(Read);

        public static IEnumerable<string> ReplayFiles()
        {
            foreach (var o in Json.Arr(Json.Parse(Read("replays/index.json")), "index"))
                yield return Json.Str(Json.Obj(o, "entry"), "file");
        }
    }

    public class ReplayParityTests
    {
        public static IEnumerable<string> Files => Handoff.ReplayFiles();

        [Test]
        public void IndexListsEveryReplayFile()
        {
            var onDisk = Directory.GetFiles(Path.Combine(Handoff.Root, "replays"), "*.json")
                .Select(Path.GetFileName).Where(f => f != "index.json").OrderBy(f => f, StringComparer.Ordinal);
            CollectionAssert.AreEqual(onDisk.ToList(), Handoff.ReplayFiles().OrderBy(f => f, StringComparer.Ordinal).ToList());
        }

        [TestCaseSource(nameof(Files))]
        public void ReplayMatchesGolden(string file)
        {
            var r = Replay.Load(Handoff.Read("replays/" + file));
            var course = Handoff.Data.CourseFor(r);
            var sim = new Simulation(Handoff.Data.Tricks);
            var byTick = r.checkpoints.ToDictionary(c => c.tick);
            int seen = 0;
            Assert.AreEqual(r.expect.ticks, r.frames.Sum(f => f.count), "frame counts add up to expect.ticks");

            var end = Replays.Run(sim, r, course, st =>
            {
                if (!byTick.TryGetValue(st.tick, out var c)) return;
                seen++;
                // Checkpoints are compared exactly: the port is bit for bit, not just within tolerance.
                string at = file + " tick " + st.tick + ": ";
                Assert.AreEqual(c.s, st.s, 0, at + "s");
                Assert.AreEqual(c.v, st.v, 0, at + "v");
                Assert.AreEqual(c.theta, st.theta, 0, at + "theta");
                Assert.AreEqual(c.gap, st.gap, 0, at + "gap");
                Assert.AreEqual(c.points, st.points, 0, at + "points");
                Assert.AreEqual(c.coins, st.coins, at + "coins");
                Assert.AreEqual(c.mode, Names.Of(st.mode), at + "mode");
            });

            Assert.AreEqual(r.checkpoints.Count, seen, "every checkpoint reached");
            var e = r.expect;
            Assert.AreEqual(e.ticks, end.tick, "ticks");
            Assert.AreEqual(e.mode, Names.Of(end.mode), "mode");
            Assert.AreEqual(e.cause, Names.Of(end.cause), "cause");
            Assert.AreEqual(e.coins, end.coins, "coins");
            Assert.AreEqual(e.score, Simulation.Score(end), "score");
            Assert.AreEqual(e.s, end.s, 1e-6, "s");
            Assert.IsTrue(Replays.Matches(r, end));
        }

        [TestCaseSource(nameof(Files))]
        public void ReplayIndexAgreesWithFile(string file)
        {
            var entry = Json.Arr(Json.Parse(Handoff.Read("replays/index.json")), "index")
                .Select(o => Json.Obj(o, "entry")).Single(o => Json.Str(o, "file") == file);
            var r = Replay.Load(Handoff.Read("replays/" + file));
            Assert.AreEqual(r.level, Json.Str(entry, "level"));
            Assert.AreEqual(r.seed.HasValue ? (double?)r.seed.Value : null, Json.OptNum(entry, "seed"));
            Assert.AreEqual(r.expect.ticks, (int)Json.Num(entry, "ticks"));
            Assert.AreEqual(r.expect.s, Json.Num(entry, "s"));
            Assert.AreEqual(r.expect.score, Json.Num(entry, "score"));
            Assert.AreEqual(r.expect.coins, (int)Json.Num(entry, "coins"));
            Assert.AreEqual(r.expect.mode, Json.Str(entry, "mode"));
            Assert.AreEqual(r.expect.cause, Json.Str(entry, "cause"));
        }

        [Test]
        public void RecorderRoundTripsAReplay()
        {
            var r = Replay.Load(Handoff.Read("replays/sunset-cove-tricks.json"));
            var rec = new Recorder();
            foreach (var i in Replays.Decode(r.frames)) rec.Push(Replays.Quantize(i));
            Assert.AreEqual(r.frames.Count, rec.Frames.Count);
            for (int k = 0; k < r.frames.Count; k++) Assert.AreEqual(r.frames[k], rec.Frames[k], "frame " + k);
        }
    }

    public class DataTests
    {
        [Test]
        public void PackageLoads()
        {
            var g = Handoff.Data;
            Assert.AreEqual(5, g.Campaign.campaign.Count);
            Assert.AreEqual(60, g.Tuning.tickHz);
            Assert.AreEqual(0, g.Boards[0].price, "the first board is the free starter");
            Assert.AreEqual(3, g.Tricks.grabs.Length);
            foreach (var id in g.Campaign.endlessPool) Assert.IsTrue(g.Levels.ContainsKey(id), id);
        }

        [Test]
        public void TuningRejectsUnknownAndMissingKeys()
        {
            var text = Handoff.Read("data/tuning.json");
            Assert.Throws<FormatException>(() => Tuning.Load(text.Replace("\"tickHz\"", "\"tickHzz\"")));
            Assert.Throws<FormatException>(() => Tuning.Load(text.Replace("{", "{\"extra\": 1,")));
        }

        [Test]
        public void CompiledItemsAreAbsoluteAndStablySorted()
        {
            foreach (var l in Handoff.Data.Levels.Values)
            {
                var c = Simulation.CompileLevel(l, Handoff.Data.Tuning);
                Assert.AreEqual(l.chunks.Sum(ch => ch.length), c.length, 1e-9, l.id);
                Assert.AreEqual(l.chunks.Sum(ch => ch.items.Count), c.items.Count, l.id);
                for (int i = 1; i < c.items.Count; i++) Assert.LessOrEqual(c.items[i - 1].s, c.items[i].s, l.id);
            }
        }

        [Test]
        public void EndlessIsDeterministic()
        {
            var g = Handoff.Data;
            var a = Simulation.BuildEndless(g.EndlessPool(), 7, g.Tuning);
            var b = Simulation.BuildEndless(g.EndlessPool(), 7, g.Tuning);
            Assert.AreEqual(a.length, b.length);
            CollectionAssert.AreEqual(a.segs.Select(s => s.id).ToList(), b.segs.Select(s => s.id).ToList());
            Assert.GreaterOrEqual(a.length, 30000);
            Assert.AreEqual("transition-0", a.segs[0].id);
            Assert.IsFalse(a.items.Any(i => i.t == "prompt"));
        }
    }

    public class RuleTests
    {
        [TestCase(0u, new[] { 0.26642920868471265, 0.0003297457005828619, 0.2232720274478197, 0.1462021479383111, 0.46732782293111086 })]
        [TestCase(1u, new[] { 0.6270739405881613, 0.002735721180215478, 0.5274470399599522, 0.9810509674716741, 0.9683778982143849 })]
        [TestCase(42u, new[] { 0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693, 0.17481389874592423 })]
        [TestCase(4294967295u, new[] { 0.8964226141106337, 0.189478256739676, 0.7156526781618595, 0.9440599093213677, 0.8452364315744489 })]
        public void Mulberry32MatchesJavaScript(uint seed, double[] expected)
        {
            var r = new Rng(seed);
            foreach (var e in expected) Assert.AreEqual(e, r.Next(), 0);
        }

        [Test]
        public void CosMatchesHandoffVectorsBitForBit()
        {
            var d = Json.Obj(Json.Parse(Handoff.Read("data/cos-vectors.json")), "cos-vectors");
            var v = Json.Arr(d["vectors"], "vectors");
            Assert.Greater(v.Count, 1000);
            int bad = 0;
            foreach (var o in v)
            {
                var pair = Json.Arr(o, "vector");
                double x = Json.Num(pair[0], "x"), c = Json.Num(pair[1], "cos");
                if (BitConverter.DoubleToInt64Bits(Fdlibm.Cos(x)) != BitConverter.DoubleToInt64Bits(c)) bad++;
            }
            Assert.AreEqual(0, bad, "Fdlibm.Cos results that differ from the web sim");
        }

        [Test]
        public void RoundIsHalfUpNotBankers()
        {
            Assert.AreEqual(3, Simulation.Round(2.5));
            Assert.AreEqual(-2, Simulation.Round(-2.5));
            Assert.AreEqual(1, Simulation.Round(0.5));
        }

        [Test]
        public void QuantizeSnapsInput()
        {
            var q = Replays.Quantize(new SimInput(-0.004, true, -5, 7));
            Assert.AreEqual(0, q.carve);
            Assert.IsFalse(double.IsNegative(q.carve), "-0 becomes 0");
            Assert.AreEqual(-1, q.spin);
            Assert.AreEqual(0, q.grab);
            Assert.AreEqual(1, Replays.Quantize(new SimInput(3, false, 0, 2)).carve);
            Assert.AreEqual(0.35, Replays.Quantize(new SimInput(0.345, false, 0, 0)).carve);
        }

        [Test]
        public void StepDoesNotMutateItsInput()
        {
            var g = Handoff.Data;
            var c = Simulation.CompileLevel(g.Levels["sunset-cove"], g.Tuning);
            var sim = new Simulation(g.Tricks);
            var s0 = Simulation.CreateState(c, g.Tuning);
            var s1 = sim.Step(s0, new SimInput(1, false, 0, 0), g.Tuning, c);
            Assert.AreEqual(0, s0.tick);
            Assert.AreEqual(0, s0.theta);
            Assert.AreEqual(1, s1.tick);
            Assert.Greater(s1.theta, 0);
        }

        [Test]
        public void BoardsAndLevels()
        {
            var g = Handoff.Data;
            var sim = new Simulation(g.Tricks);
            var t = Simulation.ApplyBoard(g.Tuning, g.Boards.Single(b => b.id == "shortboard"));
            Assert.AreEqual(g.Tuning.turnRateDeg * 1.25, t.turnRateDeg);
            Assert.AreNotSame(g.Tuning, t);
            Assert.AreEqual(1, sim.PlayerLevel(0));
            Assert.AreEqual(2, sim.PlayerLevel(sim.XpForLevel(2)));
            Assert.AreEqual(1, sim.PlayerLevel(sim.XpForLevel(2) - 1));
        }

        [Test]
        public void IceAngleStaysOnTheFace()
        {
            var t = Handoff.Data.Tuning;
            var ice = new Item { t = "ice", s = 10, th = 20 };
            for (int tick = 0; tick < 2000; tick += 7)
            {
                double a = Simulation.ItemTheta(ice, tick, t);
                Assert.That(a, Is.GreaterThanOrEqualTo(0).And.LessThan(t.lipAngleDeg));
            }
        }
    }
}
