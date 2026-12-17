// Data types for handoff/data and handoff/levels, and their loaders.
// Field names match the JSON keys exactly so the spec reads one to one.
using System;
using System.Collections.Generic;
using System.Reflection;

namespace SurfRun.Sim
{
    /// <summary>Every gameplay number (data/tuning.json). Speeds ending in Offset are relative to wave speed.</summary>
    [Serializable]
    public sealed class Tuning
    {
#pragma warning disable IDE1006 // names mirror the JSON keys
        public double tickHz, barrelRadius, lipAngleDeg, waveSpeed, startLead, startGap, maxGap;
        public double turnRateDeg, turnSpeedFalloff, wavePushDeg, climbCost, dropGain;
        public double cruiseOffset, highLineBonus, speedRelax, minSpeedOffset, maxSpeedOffset;
        public double stallRate, stallFloorOffset, launchMinOffset, launchVy, launchVyPerSpeed;
        public double airGravity, spinRateDeg, flipRateDeg, landToleranceDeg, perfectLandDeg;
        public double landBonus, landThetaDeg, landBoost, grabScorePerSec, grabMinTicks;
        public double comboTime, comboTimeMax, comboStep, comboMax, waxTime;
        public double barrelBonusGap, barrelBonusPerSec;
        public double pickupHalfWidthDeg, rockHalfWidthDeg, kelpHalfWidthDeg, kelpSlow;
        public double stunTime, foilTime, magnetTime, nitroTime, nitroBoost;
        public double closeOutSpeedMul, pearlValue, flatBonus, trickLevel;
        public double iceDriftDeg, iceHalfWidthDeg, jetskiAmpDeg, jetskiPeriod, surferAmpDeg, surferPeriod, crashHalfWidthDeg;
        public double gustPushDeg, gustLen, bergPushDeg, bergLen;
        public double boltMinThetaDeg, boltTime, ventVy, ventHalfWidthDeg;
        public double endlessBiomeLength, endlessSpeedRamp;
#pragma warning restore IDE1006

        private static readonly FieldInfo[] Fields = typeof(Tuning).GetFields(BindingFlags.Public | BindingFlags.Instance);

        public Tuning Clone() => (Tuning)MemberwiseClone();

        /// <summary>
        /// Strict: every field must be present and no unknown key is allowed, so a
        /// tuning key added on the web side fails here instead of silently reading 0.
        /// </summary>
        public static Tuning FromJson(object json)
        {
            var d = Json.Obj(json, "tuning");
            var t = new Tuning();
            foreach (var f in Fields) f.SetValue(t, Json.Num(d, f.Name));
            if (d.Count != Fields.Length)
            {
                var known = new HashSet<string>();
                foreach (var f in Fields) known.Add(f.Name);
                foreach (var k in d.Keys)
                    if (!known.Contains(k)) throw new FormatException("tuning: unknown key " + k + " (add it to Tuning.cs)");
            }
            return t;
        }

        public static Tuning Load(string text) => FromJson(Json.Parse(text));
    }

    public sealed class TrickDef
    {
        public string name;
        public double score;
        public double mult;
        public double level;
    }

    /// <summary>data/tricks.json</summary>
    public sealed class Tricks
    {
        public double xpPerLevel;
        public TrickDef spin;
        public TrickDef flip;
        public TrickDef[] grabs;

        public static Tricks Load(string text)
        {
            var d = Json.Obj(Json.Parse(text), "tricks");
            var gl = Json.Arr(d["grabs"], "grabs");
            var t = new Tricks
            {
                xpPerLevel = Json.Num(d, "xpPerLevel"),
                spin = Def(d["spin"], false),
                flip = Def(d["flip"], false),
                grabs = new TrickDef[gl.Count],
            };
            for (int i = 0; i < gl.Count; i++) t.grabs[i] = Def(gl[i], true);
            return t;
        }

        private static TrickDef Def(object o, bool grab)
        {
            var d = Json.Obj(o, "trick");
            return new TrickDef
            {
                name = Json.Str(d, "name"),
                score = grab ? 0 : Json.Num(d, "score"),
                mult = grab ? Json.Num(d, "mult") : 0,
                level = Json.Num(d, "level"),
            };
        }
    }

    /// <summary>One entry of data/boards.json.</summary>
    public sealed class Board
    {
        public string id, name, desc;
        public double price, turn, land, flat;

        public static Board[] LoadAll(string text)
        {
            var l = Json.Arr(Json.Parse(text), "boards");
            var r = new Board[l.Count];
            for (int i = 0; i < l.Count; i++)
            {
                var d = Json.Obj(l[i], "board");
                r[i] = new Board
                {
                    id = Json.Str(d, "id"), name = Json.Str(d, "name"), desc = Json.OptStr(d, "desc") ?? "",
                    price = Json.Num(d, "price"), turn = Json.Num(d, "turn"), land = Json.Num(d, "land"), flat = Json.Num(d, "flat"),
                };
            }
            return r;
        }
    }

    public sealed class Item
    {
        public string t;
        /// <summary>Metres from the chunk start in level data; absolute once compiled.</summary>
        public double s;
        public double th;
        public bool air;
        public string text;
        public double? push;
        public double? len;

        public Item WithS(double s2) => new Item { t = t, s = s2, th = th, air = air, text = text, push = push, len = len };

        public static Item FromJson(object o)
        {
            var d = Json.Obj(o, "item");
            return new Item
            {
                t = Json.Str(d, "t"), s = Json.Num(d, "s"), th = Json.Num(d, "th"),
                air = Json.OptBool(d, "air"), text = Json.OptStr(d, "text"),
                push = Json.OptNum(d, "push"), len = Json.OptNum(d, "len"),
            };
        }
    }

    public sealed class Chunk
    {
        public string id;
        public double length;
        public double? waveSpeed;
        public double? radius;
        /// <summary>[from, to] or null.</summary>
        public double[] closeOut;
        public double? weight;
        public List<Item> items = new List<Item>();

        public double Weight => weight ?? 1;

        public static Chunk FromJson(object o)
        {
            var d = Json.Obj(o, "chunk");
            var c = new Chunk
            {
                id = Json.Str(d, "id"), length = Json.Num(d, "length"),
                waveSpeed = Json.OptNum(d, "waveSpeed"), radius = Json.OptNum(d, "radius"), weight = Json.OptNum(d, "weight"),
            };
            if (d.TryGetValue("closeOut", out var co) && co != null)
            {
                var l = Json.Arr(co, "closeOut");
                c.closeOut = new double[l.Count];
                for (int i = 0; i < l.Count; i++) c.closeOut[i] = Json.Num(l[i], "closeOut");
            }
            if (d.TryGetValue("items", out var its) && its != null)
                foreach (var it in Json.Arr(its, "items")) c.items.Add(Item.FromJson(it));
            return c;
        }
    }

    public sealed class LevelData
    {
        public string id, name, sky, water;
        public bool dark;
        public List<Chunk> chunks = new List<Chunk>();

        public static LevelData Load(string text)
        {
            var d = Json.Obj(Json.Parse(text), "level");
            var l = new LevelData
            {
                id = Json.Str(d, "id"), name = Json.Str(d, "name"),
                sky = Json.OptStr(d, "sky") ?? "", water = Json.OptStr(d, "water") ?? "", dark = Json.OptBool(d, "dark"),
            };
            foreach (var c in Json.Arr(d["chunks"], "chunks")) l.chunks.Add(Chunk.FromJson(c));
            return l;
        }
    }

    /// <summary>levels/campaign.json</summary>
    public sealed class Campaign
    {
        public List<string> campaign = new List<string>();
        public List<string> bonus = new List<string>();
        public List<string> endlessPool = new List<string>();

        public static Campaign Load(string text)
        {
            var d = Json.Obj(Json.Parse(text), "campaign");
            var c = new Campaign();
            foreach (var x in Json.Arr(d["campaign"], "campaign")) c.campaign.Add(Json.Str(x, "campaign"));
            foreach (var x in Json.Arr(d["bonus"], "bonus")) c.bonus.Add(Json.Str(x, "bonus"));
            foreach (var x in Json.Arr(d["endlessPool"], "endlessPool")) c.endlessPool.Add(Json.Str(x, "endlessPool"));
            return c;
        }
    }

    public sealed class Biome
    {
        public string name, sky, water;
        public bool dark;
    }

    public sealed class Seg
    {
        public string id;
        public int biome;
        public double s0, s1, waveSpeed, radius, close0, close1;
    }

    /// <summary>A level flattened for the sim: absolute positions, items stably sorted by s.</summary>
    public sealed class Course
    {
        public string id;
        public double length;
        public List<Seg> segs = new List<Seg>();
        public List<Item> items = new List<Item>();
        public List<Biome> biomes = new List<Biome>();
    }
}
