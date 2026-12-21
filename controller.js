// Canal Rook. Standalone controller for the battle.training Armor game.
// Four-connected distance maps guide the squad through narrow crossings.
(() => {
  const F = 65536, C = 4096;
  const angle = (x, y) => Math.round(Math.atan2(y, x) * C / (2 * Math.PI));
  const wrap = a => ((a + 6144) & 4095) - 2048;
  const clamp = n => Math.round(Math.max(-F, Math.min(F, n)));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let width, height, open, goals, rules, side, home, away, main, wing, memory;
  const tile = (x, y) => (y >> 16) * width + (x >> 16);
  const midX = i => ((i % width) + 0.5) * F;
  const midY = i => (Math.floor(i / width) + 0.5) * F;

  // A multi-source wave ends inside the capture circle, even if its centre
  // is a wall. Distances are shared by every unit and both approach lanes.
  function field(goal) {
    const n = width * height, queue = new Int32Array(n);
    const cost = new Int32Array(n).fill(1e6);
    let front = 0, back = 0;
    const add = (i, c) => {
      if (open[i] && cost[i] === 1e6) {
        queue[back++] = i;
        cost[i] = c;
      }
    };
    for (let i = 0; i < n; i++) {
      if (Math.abs(midX(i) - goal.x) > goal.radius) continue;
      if (Math.hypot(midX(i) - goal.x, midY(i) - goal.y) < goal.radius * 0.61) add(i, 0);
    }
    while (front < back) {
      const i = queue[front++], c = cost[i] + 1;
      if (i % width) add(i - 1, c);
      if (i % width !== width - 1) add(i + 1, c);
      add(i - width, c);
      add(i + width, c);
    }
    return cost;
  }

  // Reject diagonal shortcuts that shave a corner off a blocked cell.
  function visiblePath(x, y, tx, ty) {
    const count = Math.ceil(5 * Math.hypot(tx - x, ty - y) / F);
    let prev = tile(x, y);
    for (let j = 1; j <= count; j++) {
      const curr = tile(x + (tx - x) * j / count, y + (ty - y) * j / count);
      if (!open[curr]) return false;
      if (prev % width !== curr % width && Math.floor(prev / width) !== Math.floor(curr / width)) {
        const shift = (curr % width) - (prev % width);
        if (!open[prev + shift] || !open[curr - shift]) return false;
      }
      prev = curr;
    }
    return true;
  }

  function waypoint(u, g) {
    const cost = g.cost;
    let cell = tile(u.x, u.y), choice = cell;
    if (cost[cell] === 0 || cost[cell] >= 1e6) return null;
    const lane = ((u.id % 3) - 1) * 1.65 * F;
    for (let step = 0; step < (u.blocked ? 1 : 7); step++) {
      let best = Infinity, pick = cell;
      for (const i of [cell - width, cell + width, cell - 1, cell + 1]) {
        if (cost[i] >= cost[cell] || !open[i] || Math.abs(i % width - cell % width) > 1) continue;
        const x = midX(i), y = midY(i);
        const v = Math.hypot(x - g.x, y - g.y - lane) / F - 0.5 * open[i] / F;
        if (v < best) { best = v; pick = i; }
      }
      if (pick === cell) break;
      cell = pick;
      if (step === 0 || visiblePath(u.x, u.y, midX(cell), midY(cell))) choice = cell;
      if (cost[cell] === 0) break;
    }
    return { x: midX(choice), y: midY(choice) };
  }

  function friendlyInLane(u, t, friends) {
    const dx = t.x - u.x, dy = t.y - u.y, l2 = dx * dx + dy * dy;
    for (const v of friends) {
      if (v.id === u.id || !v.alive) continue;
      const a = ((v.x - u.x) * dx + (v.y - u.y) * dy) / (l2 || 1);
      if (a <= 0 || a >= 1) continue;
      if (Math.hypot(v.x - u.x - a * dx, v.y - u.y - a * dy) < rules.units[v.kind].radius + 0.1 * F) return true;
    }
    return false;
  }

  function selectTarget(u, o, spec) {
    let pick, lowest = Infinity;
    for (const v of o.contacts) {
      if (v.kind === "drone" && spec.gun.antiAir === false) continue;
      const d = dist(v, u);
      if (d > 1.3 * spec.gun.maxRange) continue;
      const obstructed = friendlyInLane(u, v, o.units);
      const penalty = (obstructed ? 45 : 0) + (d > spec.gun.maxRange ? 20 : 0);
      const score = penalty + d / F * 0.48 + v.hpFrac / F * 6
        + (v.kind === "mbt" ? -5 : 0) + (v.seenBy.includes(u.id) ? -3 : 0);
      if (score < lowest) { lowest = score; pick = { v, d, obstructed }; }
    }
    return pick;
  }

  function command(u, o, index) {
    const spec = rules.units[u.kind], goal = goals[index];
    const out = { id: u.id };
    const foe = selectTarget(u, o, spec);
    const holding = dist(u, goal) < goal.radius * 0.73;
    const f = memory[u.id];
    let path;
    if (!holding) {
      if (!f.next || o.tick % 5 === 0 || u.blocked || f.goal !== index || dist(u, f.next) < 0.52 * F) {
        f.next = waypoint(u, goal);
        f.goal = index;
      }
      path = f.next;
    }
    const point = path || (foe ? foe.v : away);
    const delta = wrap(angle(point.x - u.x, point.y - u.y) - u.heading);
    let pause = !path;
    const aim = foe ? foe.v : away;
    if (foe) {
      const { v, d, obstructed } = foe;
      const lag = d / spec.gun.shellSpeed;
      const turn = v.heading * Math.PI * 2 / C;
      out.aimAt = [Math.round(v.x + Math.cos(turn) * v.speed * lag),
                   Math.round(v.y + Math.sin(turn) * v.speed * lag)];
      const miss = wrap(angle(out.aimAt[0] - u.x, out.aimAt[1] - u.y) - u.turret);
      const linedUp = Math.abs(miss) <= spec.turretRate + spec.gun.aimTolerance * 0.6;
      const ready = d <= spec.gun.maxRange && !obstructed && u.ammo !== 0;
      if (ready && u.reload === 0 && linedUp) out.fire = true;
      if (ready && u.reload <= 12 && u.kind === "mbt" && v.seenBy.includes(u.id)) pause = true;
    } else {
      out.aimAt = [aim.x, aim.y];
    }
    if (o.canMove) {
      out.steer = clamp(delta * F / spec.turnRate);
      if (!pause) {
        const speed = Math.abs(delta) < 210 ? 1 : Math.abs(delta) < 455 ? 0.48 : 0;
        out.throttle = clamp(F * speed);
      }
    }
    return out;
  }

  globalThis.controller = {
    draft() { return ["mbt", "mbt", "mbt"]; },
    hello(h) {
      rules = h.rules; side = h.side;
      ({ width, height } = h.map);
      open = Int32Array.from(h.map.terrain, t => rules.terrainSpeed[t] || 0);
      const spawn = n => ({ x: (h.map.spawns[n][0] + 0.5) * F, y: (h.map.spawns[n][1] + 0.5) * F });
      home = spawn(side); away = spawn(1 - side);
      goals = h.objectives.map(g => ({ ...g, cost: field(g) }));
      const depth = i => goals[i].cost[tile(home.x, home.y)];
      const preference = i => depth(i) - 23 * goals[i].weight;
      const order = goals.map((g, i) => i).sort((a, b) => preference(a) - preference(b));
      main = order[0];
      wing = order.slice(1).sort((a, b) => depth(a) - depth(b))[0] ?? main;
      memory = {};
      for (const u of h.units) memory[u.id] = {};
    },
    tick(o) {
      const live = o.units.filter(u => u.alive);
      const runner = live[live.length - 1];
      const split = live.length > 1;
      return { units: live.map(u => command(u, o, split && u.id === runner.id ? wing : main)) };
    }
  };
})();
