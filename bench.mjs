// Put an unmodified official arena-sim.mjs beside this file before running.
import { RULES_S3 as rules, runMatch, makeHouseBot, urbanFamilyFor } from "./arena-sim.mjs";
import "./controller.js";

const tested = globalThis.controller;
const count = Number(process.argv[2] || 6);
const start = Number(process.argv[3] || 1);
const variants = (process.argv[4] || "brawler,hunter").split(",");
if (!Number.isInteger(count) || count < 1 || !Number.isInteger(start)) throw Error("Use positive integers");
const results = {};
const maps = {};
let failures = 0, building = 0, hullTicks = 0, refused = 0, mostBlocked = 0;
const errors = {};
const measure = {
  draft(h) { return tested.draft(h); },
  hello(h) { tested.hello(h); },
  tick(o) {
    for (const r of o.lastRefused || []) {
      refused++;
      errors[r.reason] = (errors[r.reason] || 0) + 1;
    }
    try { return tested.tick(o); }
    catch (e) { if (++failures === 1) console.error(e); return { units: [] }; }
  },
};
for (const style of variants) {
  const score = results[style] = { won: 0, lost: 0, tied: 0 };
  for (let seed = start; seed < start + count; seed++) {
    const family = urbanFamilyFor(seed, rules.urban.families);
    const mapScore = maps[family] ||= { won: 0, lost: 0, tied: 0 };
    for (let side = 0; side < 2; side++) {
      const house = makeHouseBot({ style, seed: 7 });
      let blockedHere = 0, aliveHere = 0;
      const r = runMatch(seed, side ? house : measure, side ? measure : house, {
        rules, onTick(s, events) {
          for (const u of s.units) if (u.side === side && u.alive) aliveHere++;
          for (const e of events) {
            if (e.kind === "blocked" && ["building","corner"].includes(e.reason) &&
                s.units.some(u => u.id === e.unit && u.side === side)) blockedHere++;
          }
        }
      });
      if (failures) throw Error("Controller failed.");
      const key = r.final.winner == null ? "tied" : r.final.winner === side ? "won" : "lost";
      score[key]++; mapScore[key]++;
      mostBlocked = Math.max(mostBlocked, blockedHere / (aliveHere || 1));
      hullTicks += aliveHere; building += blockedHere;
    }
  }
}
console.log(JSON.stringify({version: rules.version, count, start, results, maps, building, hullTicks, mostBlocked, failures, refused, errors}));
