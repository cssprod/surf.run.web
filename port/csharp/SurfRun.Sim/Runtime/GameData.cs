// Everything in a handoff package, loaded through a caller-supplied reader so
// Unity can feed TextAssets or StreamingAssets and .NET can read files.
using System;
using System.Collections.Generic;

namespace SurfRun.Sim
{
    public sealed class GameData
    {
        public Tuning Tuning;
        public Tricks Tricks;
        public Board[] Boards;
        public Campaign Campaign;
        public readonly Dictionary<string, LevelData> Levels = new Dictionary<string, LevelData>();

        /// <param name="read">Returns the text of a path relative to the package root, e.g. "data/tuning.json".</param>
        public static GameData Load(Func<string, string> read)
        {
            var g = new GameData
            {
                Tuning = Tuning.Load(read("data/tuning.json")),
                Tricks = Tricks.Load(read("data/tricks.json")),
                Boards = Board.LoadAll(read("data/boards.json")),
                Campaign = Campaign.Load(read("levels/campaign.json")),
            };
            var ids = new List<string>(g.Campaign.campaign);
            ids.AddRange(g.Campaign.bonus);
            ids.AddRange(g.Campaign.endlessPool);
            foreach (var id in ids)
            {
                if (g.Levels.ContainsKey(id)) continue;
                var l = LevelData.Load(read("levels/" + id + ".json"));
                if (l.id != id) throw new FormatException("levels/" + id + ".json has id " + l.id);
                g.Levels[id] = l;
            }
            return g;
        }

        public List<LevelData> EndlessPool()
        {
            var r = new List<LevelData>();
            foreach (var id in Campaign.endlessPool) r.Add(Levels[id]);
            return r;
        }

        /// <summary>The course a replay runs on: a level, or Endless built from the replay's seed and tuning.</summary>
        public Course CourseFor(Replay r)
        {
            if (r.level == "endless")
            {
                if (!r.seed.HasValue) throw new FormatException("endless replay without a seed");
                return Simulation.BuildEndless(EndlessPool(), r.seed.Value, r.tuning);
            }
            return Simulation.CompileLevel(Levels[r.level], r.tuning);
        }
    }
}
