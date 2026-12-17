"use strict";
// Tidewright • all turns are applied through the same command validator.
function makeTide() {
  const goods = ["Timber", "Canvas", "Copper", "Citrus"],
    names = [...goods, "Exchange", "Cutter", "Wharf", "Lantern", "Sea"];
  const crews = ["Coral", "Jade", "Iris", "Gold"],
    colors = ["#ff765d", "#67efb1", "#c4a0ff", "#ffe07b"];
  const terrain = ["#83bd67", "#d4c098", "#be7b62", "#c5cc5b", "#ebe2b6"],
    dark = ["#4b8961", "#a18684", "#89505b", "#829c4b", "#b19a79"];
  const recipes = [
    [1, 1, 1, 0],
    [1, 1, 2, 0],
  ];
  const contracts = [
    ["Signal flags", 0, 1, 2, 1],
    ["Lantern oil", 0, 0, 1, 3],
    ["Orchard crates", 2, 0, 0, 2],
    ["Hull plates", 2, 0, 2, 0],
    ["Festival tents", 1, 3, 0, 0],
    ["Spice fleet", 0, 2, 0, 2],
    ["Survey gear", 1, 1, 1, 1],
    ["Trade charter", 1, 0, 2, 1],
  ];
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  const can = (p, cost) => cost.every((n, i) => p.cargo[i] >= n);
  const hexDist = (a, b) =>
    Math.max(
      Math.abs(a.q - b.q),
      Math.abs(a.r - b.r),
      Math.abs(a.q + a.r - b.q - b.r),
    );
  const positions = [];
  for (let r = -3; r <= 3; r++)
    for (let q = -3; q <= 3; q++)
      if (Math.abs(q + r) <= 3) positions.push({ q, r });
  function rand(seed) {
    let n = seed;
    return () => {
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      return n / 4294967296;
    };
  }
  function shuffle(arr, random) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function chart(seed = 81) {
    const rng = rand(seed),
      bag = shuffle(
        Array.from({ length: 36 }, (_, i) => i % 4),
        rng,
      );
    const tiles = positions.map((p, i) => (i === 18 ? 4 : bag.pop()));
    const homes = [16, 20, 5, 31];
    homes.forEach((v, i) => {
      const j = tiles.findIndex((a, k) => a === i && !homes.includes(k));
      if (j >= 0) [tiles[v], tiles[j]] = [i, tiles[v]];
    });
    return {
      version: 3,
      game: "tide",
      name: "The Saffron Reach",
      seed,
      tiles,
      homes,
      goal: 19,
      rounds: 16,
      art: defaultArt(),
    };
  }
  function validate(doc) {
    if (
      !doc ||
      doc.version !== 3 ||
      doc.game !== "tide" ||
      typeof doc.name !== "string" ||
      doc.name.length > 80 ||
      !int(doc.seed, 1, 999999) ||
      !int(doc.goal, 5, 40) ||
      !int(doc.rounds, 5, 40) ||
      !Array.isArray(doc.tiles) ||
      doc.tiles.length !== 37 ||
      !doc.tiles.every((k) => int(k, 0, 4)) ||
      !doc.tiles.includes(4) ||
      !Array.isArray(doc.homes) ||
      doc.homes.length !== 4 ||
      new Set(doc.homes).size !== 4 ||
      !doc.homes.every((k) => int(k, 0, 36) && doc.tiles[k] !== 4)
    )
      throw Error("Use four different home islands and at least one exchange.");
    if (
      !Array.isArray(doc.art) ||
      doc.art.length !== names.length ||
      !doc.art.every(
        (a) =>
          Array.isArray(a) &&
          a.length === 576 &&
          a.every(
            (c) =>
              c === null ||
              (typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c)),
          ),
      )
    )
      throw Error("Invalid 24 × 24 artwork.");
    return doc;
  }
  function start(doc, count = 3, humans = 1) {
    validate(doc);
    if (!int(count, 2, 4) || !int(humans, 1, count))
      throw Error("Choose 2–4 crews and at least one local player.");
    const deck = shuffle(
      contracts.map((_, i) => i),
      rand(doc.seed + 87),
    );
    const s = {
      round: 1,
      turn: 0,
      actions: 3,
      sailed: false,
      harvested: false,
      swapped: false,
      players: [],
      owner: Array(37).fill(-1),
      rank: Array(37).fill(0),
      routes: [],
      market: deck.splice(0, 3),
      deck,
      events: [],
      winner: -1,
      lastRound: false,
      humans,
      trade: null,
    };
    for (let i = 0; i < count; i++) {
      const tile = doc.homes[i];
      s.players.push({ at: tile, cargo: [2, 2, 2, 2], vp: 1, delivered: 0 });
      s.owner[tile] = i;
      s.rank[tile] = 1;
    }
    log(s, "The fleet sets out. " + crews[0] + " sails first.");
    return s;
  }
  function log(s, text) {
    s.events.unshift(text);
    s.events.length = Math.min(36, s.events.length);
  }
  const tide = (d, s) => (d.seed + s.round * 3) % 4;
  function range(d, s, to) {
    const at = s.players[s.turn].at;
    return (
      hexDist(positions[at], positions[to]) <=
        (s.owner[at] === s.turn && s.rank[at] === 2 ? 2 : 1) ||
      s.routes.some(
        (a) =>
          a.owner === s.turn &&
          ((a.from === at && a.to === to) || (a.from === to && a.to === at)),
      )
    );
  }
  function check(d, s, c) {
    if (s.winner !== -1) return "Match finished";
    const p = s.players[s.turn],
      at = p.at,
      tile = d.tiles[at],
      own = s.owner[at] === s.turn;
    if (s.trade)
      return ["accept", "decline"].includes(c.type)
        ? ""
        : "Resolve the trade first";
    if (c.type === "end") return "";
    if (c.type === "sail") {
      if (!int(c.to, 0, 36) || c.to === at || !range(d, s, c.to))
        return "Choose a reachable island";
      if (!s.sailed) return "";
    }
    if (!s.actions) return "No actions left";
    switch (c.type) {
      case "sail":
        return "";
      case "harvest":
        return s.harvested
          ? "Already gathered this turn"
          : tile === 4
            ? "Exchange has no crop"
            : "";
      case "build":
        return tile === 4 || s.owner[at] !== -1
          ? "Choose an unclaimed island"
          : !can(p, recipes[0])
            ? "Need timber, canvas and copper"
            : "";
      case "light":
        return !own || s.rank[at] !== 1
          ? "Requires your wharf"
          : !can(p, recipes[1])
            ? "Need timber, canvas and two copper"
            : "";
      case "deliver":
        return !int(c.index, 0, 2)
          ? "Choose an order"
          : !own && tile !== 4
            ? "Deliver at your port or an exchange"
            : !can(p, contracts[s.market[c.index]].slice(1))
              ? "Cargo incomplete"
              : "";
      case "swap":
      case "offer":
        if (!int(c.give, 0, 3) || !int(c.take, 0, 3) || c.give === c.take)
          return "Choose different goods";
        if (c.type === "swap")
          return p.cargo[c.give] < (tile === 4 ? 1 : 2)
            ? "Not enough cargo"
            : "";
        if (
          !int(c.other, 0, s.players.length - 1) ||
          c.other === s.turn ||
          !int(c.qty, 1, 3) ||
          !int(c.want, 1, 3)
        )
          return "Invalid offer";
        if (s.swapped) return "Already proposed a trade";
        return p.cargo[c.give] < c.qty ||
          s.players[c.other].cargo[c.take] < c.want
          ? "Check both holds"
          : "";
      default:
        return "Unknown action";
    }
  }
  function act(d, s, c) {
    const error = check(d, s, c);
    if (error) throw Error(error);
    const index = s.turn,
      p = s.players[index],
      at = p.at,
      k = d.tiles[at];
    const say = (text) => log(s, crews[index] + " " + text);
    const spend = (cost) => cost.forEach((v, i) => (p.cargo[i] -= v));
    switch (c.type) {
      case "end": {
        s.turn = (index + 1) % s.players.length;
        if (!s.turn) {
          if (s.lastRound || s.round >= d.rounds) {
            const order = s.players
              .map((_, i) => i)
              .sort(
                (a, b) =>
                  s.players[b].vp - s.players[a].vp ||
                  s.players[b].delivered - s.players[a].delivered ||
                  sum(s.players[b].cargo) - sum(s.players[a].cargo) ||
                  a - b,
              );
            s.winner = order[0];
            log(s, crews[s.winner] + " wins the regatta.");
            return;
          }
          s.round++;
          d.tiles.forEach((t, i) => {
            if (s.owner[i] >= 0 && t !== 4)
              s.players[s.owner[i]].cargo[t] +=
                s.rank[i] + Number(t === tide(d, s));
          });
          log(
            s,
            "Round " + s.round + " · " + goods[tide(d, s)] + " harvest bonus.",
          );
        }
        s.actions = 3;
        s.sailed = false;
        s.harvested = false;
        s.swapped = false;
        return;
      }
      case "sail":
        if (s.sailed) s.actions--;
        s.sailed = true;
        p.at = c.to;
        if (s.owner[c.to] >= 0 && s.owner[c.to] !== index) {
          const n = d.tiles[c.to];
          if (p.cargo[n]) {
            p.cargo[n]--;
            s.players[s.owner[c.to]].cargo[n]++;
            say("paid a " + goods[n] + " toll.");
          }
        }
        return;
      case "harvest": {
        const n = 2 + Number(k === tide(d, s));
        p.cargo[k] += n;
        s.harvested = true;
        say("gathered " + n + " " + goods[k] + ".");
        break;
      }
      case "build": {
        spend(recipes[0]);
        const ports = s.owner
          .map((v, i) => (v === index ? i : -1))
          .filter((i) => i >= 0);
        ports.sort(
          (a, b) =>
            hexDist(positions[a], positions[at]) -
            hexDist(positions[b], positions[at]),
        );
        s.routes.push({ owner: index, from: ports[0], to: at });
        s.owner[at] = index;
        s.rank[at] = 1;
        p.vp++;
        say("opened a route to " + label(at) + " · +1");
        break;
      }
      case "light":
        spend(recipes[1]);
        s.rank[at] = 2;
        p.vp += 2;
        say("lit a lantern at " + label(at) + " · +2");
        break;
      case "deliver": {
        const card = s.market[c.index];
        spend(contracts[card].slice(1));
        s.deck.push(card);
        s.market[c.index] = s.deck.shift();
        p.delivered++;
        p.vp += 3;
        say("delivered " + contracts[card][0] + " · +3");
        break;
      }
      case "swap":
        p.cargo[c.give] -= k === 4 ? 1 : 2;
        p.cargo[c.take]++;
        say("exchanged cargo for " + goods[c.take] + ".");
        break;
      case "offer":
        s.swapped = true;
        s.trade = { ...c };
        return;
      case "decline":
        s.trade = null;
        say("had an offer declined.");
        return;
      case "accept": {
        const a = s.trade,
          q = s.players[a.other];
        p.cargo[a.give] -= a.qty;
        q.cargo[a.give] += a.qty;
        p.cargo[a.take] += a.want;
        q.cargo[a.take] -= a.want;
        say("traded with " + crews[a.other] + ".");
        s.trade = null;
        break;
      }
    }
    s.actions--;
    if (p.vp >= d.goal && !s.lastRound) {
      s.lastRound = true;
      log(s, "Target reached. Finish the round.");
    }
  }
  function policy(d, s) {
    if (s.trade) {
      const a = s.trade,
        q = s.players[a.other];
      return {
        type:
          a.qty >= a.want && q.cargo[a.give] < q.cargo[a.take]
            ? "accept"
            : "decline",
      };
    }
    const p = s.players[s.turn],
      ok = (c) => !check(d, s, c);
    if (!s.actions) return { type: "end" };
    for (const index of [0, 1, 2])
      if (ok({ type: "deliver", index })) return { type: "deliver", index };
    const target = contracts[s.market[0]].slice(1);
    if (ok({ type: "build" })) return { type: "build" };
    if (!s.harvested && d.tiles[p.at] !== 4 && p.cargo[d.tiles[p.at]] < 3)
      return { type: "harvest" };
    if (ok({ type: "light" }) && s.round % 2 === 0) return { type: "light" };
    if (!s.sailed) {
      const choices = d.tiles
        .map((k, to) => ({
          type: "sail",
          to,
          weight:
            (s.owner[to] === -1 ? 3 : s.owner[to] === s.turn ? 1 : -2) +
            (k === 4 ? 2 : target[k] - p.cargo[k]) +
            (s.owner[to] === s.turn && sum(p.cargo) > 6 ? 4 : 0),
        }))
        .filter(ok);
      choices.sort((a, b) => b.weight - a.weight);
      if (choices.length) return { type: "sail", to: choices[0].to };
    }
    if (ok({ type: "harvest" })) return { type: "harvest" };
    const surplus = p.cargo.map((v, i) => v - target[i]),
      give = surplus.indexOf(Math.max(...surplus)),
      take = surplus.indexOf(Math.min(...surplus));
    if (surplus[take] < 0 && ok({ type: "swap", give, take }))
      return { type: "swap", give, take };
    if (ok({ type: "light" })) return { type: "light" };
    return { type: "end" };
  }
  const label = (i) =>
    String.fromCharCode(68 + positions[i].r) + (positions[i].q + 4);
  function defaultArt() {
    const ink = "#202b45",
      ivory = "#ffefd0",
      amber = "#ffbf4a",
      scarlet = "#e45541";
    return names.map((name, k) => {
      const a = Array(576).fill(null);
      function r(x, y, w, h, c) {
        for (let j = y; j < y + h; j++)
          for (let i = x; i < x + w; i++)
            if (i >= 0 && i < 24 && j >= 0 && j < 24) a[j * 24 + i] = c;
      }
      function line(x, y, u, v, c) {
        const n = Math.max(Math.abs(x - u), Math.abs(y - v), 1);
        for (let i = 0; i <= n; i++)
          r(
            Math.round(x + ((u - x) * i) / n),
            Math.round(y + ((v - y) * i) / n),
            1,
            1,
            c,
          );
      }
      function roof(x, y, w, h, c) {
        for (let i = 0; i < h; i++) {
          const f = Math.floor((w * (i + 1)) / h);
          r(x - f, y + i, 2 * f + 1, 1, ink);
          if (i) r(x - f + 1, y + i, f, 1, c);
          if (f > 1) r(x + 1, y + i, f - 1, 1, "#984453");
        }
      }
      function pine(x, y, n) {
        r(x - 1, y + n, 3, 6, ink);
        r(x, y + n, 1, 5, "#b77139");
        for (let j = 0; j < n + 3; j++) {
          const f = Math.floor(j * 0.35) + (j % 4 === 3 ? 1 : 0);
          r(x - f, y + j, f * 2 + 1, 1, ink);
          if (j > 0) {
            r(x - f + 1, y + j, f, 1, j % 4 === 0 ? "#22905b" : "#6dbf4a");
            r(x + 1, y + j, f - 1, 1, "#146959");
          }
        }
      }
      function house(x, y, w, h, c) {
        r(x - w, y, 2 * w + 1, h, ink);
        r(x - w + 1, y + 1, w, h - 2, ivory);
        r(x + 1, y + 1, w - 1, h - 2, "#d58d57");
        r(x - 1, y + h - 4, 2, 4, ink);
        roof(x, y - 5, w + 1, 6, c);
      }
      if (k === 0) {
        pine(6, 5, 10);
        pine(17, 4, 11);
        pine(11, 1, 15);
      }
      if (k === 1) {
        house(11, 14, 4, 8, "#ec6141");
        r(10, 6, 3, 11, ivory);
        r(9, 7, 1, 10, ink);
        r(13, 7, 1, 10, ink);
        for (const [x, y] of [
          [-1, -1],
          [1, 1],
          [-1, 1],
          [1, -1],
        ]) {
          line(11, 10, 11 + 8 * x, 10 + 8 * y, ink);
          for (let i = 3; i < 8; i++) {
            r(11 + i * x, 10 + (i - 1) * y, 2, 2, ivory);
            r(11 + (i + 1) * x, 10 + (i - 1) * y, 1, 1, ink);
          }
        }
        r(10, 9, 3, 3, ink);
        r(11, 10, 1, 1, amber);
      }
      if (k === 2) {
        for (const [x, y, n] of [
          [7, 6, 13],
          [15, 2, 17],
          [16, 12, 9],
        ]) {
          for (let i = 0; i < n; i++) {
            const f = Math.min(6, Math.floor(i * 0.55));
            r(x - f, y + i, 2 * f + 1, 1, ink);
            if (f > 0) {
              r(x - f + 1, y + i, f, 1, i < 6 ? ivory : "#97607a");
              r(x + 1, y + i, f - 1, 1, "#5e456a");
            }
          }
        }
        for (const x of [5, 10, 16]) {
          r(x, 17, 5, 5, ink);
          r(x + 1, 18, 3, 3, "#e47939");
          r(x + 1, 18, 2, 1, amber);
        }
      }
      if (k === 3) {
        for (const [x, y] of [
          [6, 6],
          [17, 5],
          [11, 2],
        ]) {
          r(x - 1, y + 7, 3, 9, ink);
          r(x, y + 9, 1, 7, "#994632");
          for (let i = 0; i < 11; i++) {
            const v = Math.min(5, i + 2, 12 - i);
            r(x - v, y + i, 2 * v + 1, 1, ink);
            if (i > 0 && i < 10)
              r(x - v + 1, y + i, 2 * v - 1, 1, i < 5 ? "#56993d" : "#266943");
          }
          for (const [dx, dy] of [
            [-3, 3],
            [2, 4],
            [-1, 7],
          ]) {
            r(x + dx, y + dy, 2, 2, "#ff7b32");
            r(x + dx, y + dy, 1, 1, "#ffed76");
          }
        }
      }
      if (k === 4 || k === 6) {
        r(2, 19, 21, 3, ink);
        r(3, 19, 19, 1, "#e59e58");
        house(7, 12, 4, 8, "#3b99ad");
        house(15, 9, 5, 11, scarlet);
        r(14, 1, 1, 5, ink);
        r(15, 1, 5, 2, k === 4 ? amber : ivory);
        if (k === 4) {
          r(3, 13, 16, 3, ink);
          for (let i = 0; i < 7; i++)
            r(4 + i * 2, 13, 2, 2, i % 2 ? ivory : scarlet);
        }
      }
      if (k === 5) {
        r(11, 1, 2, 18, ink);
        r(13, 1, 6, 2, scarlet);
        r(13, 3, 3, 1, scarlet);
        for (let j = 0; j < 12; j++) {
          const w = Math.floor(j * 0.78);
          r(10 - w, 4 + j, w + 1, 1, ink);
          if (w > 1 && j < 11)
            r(11 - w, 4 + j, w - 1, 1, j < 9 ? ivory : "#ffb460");
          r(13, 6 + j, 1 + Math.floor(w * 0.8), 1, ink);
          if (w > 2 && j < 11)
            r(14, 6 + j, Math.floor(w * 0.8) - 1, 1, "#fc8261");
        }
        for (let j = 0; j < 5; j++) {
          r(1 + j, 17 + j, 22 - 2 * j, 1, ink);
          if (j === 1 || j === 2) r(3 + j, 17 + j, 18 - 2 * j, 1, "#b26733");
        }
        r(3, 22, 17, 1, "#c7ffff");
      }
      if (k === 7) {
        for (let i = 0; i < 13; i++) {
          const w = 3 + Math.floor(i / 6);
          r(12 - w, 9 + i, w * 2 + 1, 1, ink);
          r(13 - w, 9 + i, w * 2 - 1, 1, i % 6 < 3 ? ivory : scarlet);
        }
        r(7, 8, 11, 2, ink);
        r(8, 4, 9, 5, ink);
        r(9, 5, 7, 3, amber);
        r(11, 5, 3, 2, ivory);
        roof(12, 0, 5, 5, scarlet);
        r(2, 6, 4, 1, amber);
        r(19, 6, 4, 1, amber);
      }
      if (k === 8) {
        for (let i = 0; i < 3; i++) {
          const y = 9 + i * 3;
          line(2, y, 7, y - 2, "#aefff7");
          line(8, y - 2, 13, y + 1, "#6ecbd4");
          line(14, y + 1, 21, y - 1, "#a5eaf1");
        }
      }
      return a;
    });
  }
  function sprite(c, a, x, y, k = 1) {
    for (let i = 0; i < a.length; i++)
      if (a[i]) {
        c.fillStyle = a[i];
        c.fillRect(
          Math.round(x + (i % 24) * k),
          Math.round(y + Math.floor(i / 24) * k),
          Math.ceil(k),
          Math.ceil(k),
        );
      }
  }
  const xy = (i) => [
    450 + 110 * (positions[i].q + 0.5 * positions[i].r),
    350 + 95 * positions[i].r,
  ];
  function hit(x, y) {
    return positions.findIndex((_, i) => {
      const [u, v] = xy(i),
        a = Math.abs(u - x),
        b = Math.abs(v - y);
      return a < 54 && b < 62 - a * 0.577;
    });
  }
  function draw(ctx, d, s, selected = -1, editing = false, hover = -1) {
    const c = ctx;
    const rect = (x, y, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    const circle = (x, y, r, col) => {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = col;
      c.fill();
    };
    function text(str, x, y, col = "#fff6d2", sz = 14) {
      c.fillStyle = col;
      c.textAlign = "center";
      c.font = "bold " + sz + "px monospace";
      c.fillText(str, x, y);
    }
    function polygon(x, y, r, col, border, width = 1) {
      c.beginPath();
      for (let n = 0; n < 6; n++) {
        const a = ((n + 0.5) * Math.PI) / 3;
        c.lineTo(
          Math.round(x + Math.cos(a) * r),
          Math.round(y + Math.sin(a) * r),
        );
      }
      c.closePath();
      c.fillStyle = col;
      c.fill();
      if (border) {
        c.strokeStyle = border;
        c.lineWidth = width;
        c.stroke();
      }
    }
    const randf = rand(d.seed);
    const g = c.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, "#1b607d");
    g.addColorStop(0.58, "#13465f");
    g.addColorStop(1, "#102e46");
    rect(0, 0, 900, 720, g);
    for (let j = 0; j < 1150; j++) {
      const x = Math.floor(randf() * 900),
        y = Math.floor(randf() * 720);
      rect(x, y, randf() * 12 + 3, 2, j % 2 ? "#ffffff10" : "#061c3830");
    }
    for (const [x, y, k] of [
      [46, 62, 2],
      [749, 584, 2],
      [95, 559, 1],
      [802, 155, 1],
      [148, 46, 1],
      [252, 655, 1],
    ])
      sprite(c, d.art[8], x, y, k);
    for (let i = 0; i < 37; i++) {
      const [x, y] = xy(i),
        k = d.tiles[i],
        o = s.owner[i],
        p = s.players[s.turn],
        canSail =
          !editing &&
          s.winner < 0 &&
          range(d, s, i) &&
          i !== p.at &&
          (!s.sailed || s.actions);
      polygon(x, y, 62, "#297b8a", "#1a586c", 1);
      polygon(x, y + 5, 57, "#0e334c");
      polygon(x, y + 3, 55, "#1a7785", "#5bc3ba", 2);

      polygon(x, y + 7, 49, "#845849", "#142f45", 2);
      polygon(x, y + 4, 49, "#edbb75");
      polygon(x, y, 49, "#f8dda1");
      polygon(x, y - 2, 44, dark[k]);
      polygon(x, y - 5, 43, terrain[k]);
      for (let j = 0; j < 20; j++) {
        const u = randf() * 60 - 30,
          v = randf() * 34 - 17;
        rect(
          x + u,
          y + v,
          3 + randf() * 5,
          3,
          j % 2 ? "#fff5b34d" : "#2a40352b",
        );
      }
      if (canSail) polygon(x, y, 55, "#ffffff00", "#a2dcd4", 2);
      if (o >= 0) polygon(x, y, 50, "#ffffff00", colors[o], 4);
      if (i === hover || i === selected)
        polygon(
          x,
          y,
          58,
          "#ffffff19",
          i === selected ? "#fff5ac" : "#ffffff",
          4,
        );
    }
    c.lineCap = "round";
    for (const { from, to, owner } of s.routes) {
      c.beginPath();
      c.moveTo(...xy(from));
      c.lineTo(...xy(to));
      c.setLineDash([6, 8]);
      c.strokeStyle = "#142d3e";
      c.lineWidth = 7;
      c.stroke();
      c.strokeStyle = colors[owner];
      c.lineWidth = 3;
      c.stroke();
      c.setLineDash([]);
    }
    for (let i = 0; i < 37; i++) {
      const [x, y] = xy(i),
        k = d.tiles[i],
        o = s.owner[i];

      if (o >= 0) {
        sprite(c, d.art[s.rank[i] === 2 ? 7 : 6], x - 24, y - 38, 2);
        sprite(c, d.art[k], x - 35, y - 30);
      } else sprite(c, d.art[k], x - 24, y - 34, 2);
      rect(x - 19, y + 15, 38, 17, "#162a3eea");
      text(
        o >= 0
          ? crews[o].slice(0, 3).toUpperCase()
          : k === 4
            ? "1:1"
            : label(i),
        x,
        y + 28,
        o >= 0 ? colors[o] : "#fff1d2",
        13,
      );
      if (k === tide(d, s) && !editing) {
        circle(x + 30, y - 18, 9, "#173b42");
        text("+", x + 30, y - 13, "#ffe67d", 17);
      }
      if (editing && d.homes.includes(i)) {
        const n = d.homes.indexOf(i);
        circle(x + 28, y - 27, 14, "#142d43");
        text("P" + (n + 1), x + 28, y - 22, colors[n], 15);
      }
    }
    if (!editing)
      for (const [i, p] of s.players.entries()) {
        const [x, y] = xy(p.at),
          offset =
            s.players.slice(0, i).filter((v) => v.at === p.at).length * 16;
        circle(x + 28 - offset, y + 7, 23, "#10283fe6");
        circle(x + 28 - offset, y + 7, 20, colors[i]);
        sprite(c, d.art[5], x + 10 - offset, y - 13, 1.5);
      }
    for (let n = 0; n < 4; n++) {
      const a = (n * Math.PI) / 2,
        x = 815,
        y = 75;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.sin(a + 0.55) * 11, y - Math.cos(a + 0.55) * 11);
      c.lineTo(x + Math.sin(a) * 33, y - Math.cos(a) * 33);
      c.fillStyle = "#ffebb3a0";
      c.fill();
    }
    text("N", 815, 33, "#f6deb6", 15);
    text("T I D E W R I G H T", 122, 681, "#d6eeebaa", 13);
  }
  function mount(root, doc, restore = null) {
    const d = validate(doc);
    let state = null,
      selected = 0,
      mode = "port",
      hover = -1,
      notice = "",
      undo = [],
      busy = false;
    const el = (parent, tag, text = "", cls = "") => {
      const n = document.createElement(tag);
      n.className = cls;
      n.textContent = text;
      parent.append(n);
      return n;
    };
    const btn = (p, label, fn, cls = "") => {
      const n = el(p, "button", label, cls);
      n.onclick = fn;
      return n;
    };
    const choice = (p, values, value) => {
      const n = el(p, "select");
      values.forEach((v, i) => (el(n, "option", v).value = i));
      n.value = value;
      return n;
    };
    const art = (p, i) => {
      const n = el(p, "canvas");
      n.width = n.height = 24;
      n.title = names[i];
      sprite(n.getContext("2d"), d.art[i], 0, 0);
    };
    const icon = (p, i, text) => {
      const n = el(p, "span", "", "tw-icon");
      art(n, i);
      el(n, "b", text);
      return n;
    };
    const post = () => {
      if (parent !== window)
        parent.postMessage({ tideSave: structuredClone(state) }, "*");
    };
    root.className = "tw";
    const header = el(root, "header"),
      brand = el(header, "strong", "Tidewright"),
      sub = el(header, "span", d.name),
      nav = el(header, "nav");
    const grid = el(root, "div", "", "tw-grid"),
      left = el(grid, "aside"),
      center = el(grid, "main"),
      right = el(grid, "aside");
    const board = el(center, "canvas");
    board.width = 900;
    board.height = 720;
    board.tabIndex = 0;
    board.setAttribute("aria-label", "Island chart");
    const lower = el(center, "footer");
    const overlay = el(root, "div", "", "tw-shade");
    function panel(title) {
      overlay.replaceChildren();
      overlay.hidden = false;
      const box = el(overlay, "section");
      el(box, "h2", title);
      return box;
    }
    function close() {
      overlay.hidden = true;
    }
    function paint() {
      draw(
        board.getContext("2d"),
        d,
        state || start(d, 3),
        selected,
        false,
        hover,
      );
    }
    function guide() {
      const box = panel("How to play");
      for (const [h, p] of [
        [
          "Win the regatta",
          "Reach " +
            d.goal +
            " prestige or finish round " +
            d.rounds +
            ". Every crew gets an equal number of turns. Ties use deliveries, then cargo, then crew order.",
        ],
        [
          "Sail and gather",
          "Click an outlined island and choose Sail. Your first voyage is free each turn. Spend three actions on extra voyages, gathering, building, trading or deliveries. Gather once per turn for two goods, plus one for the favored crop.",
        ],
        [
          "Grow a network",
          "A wharf costs one timber, one canvas and one copper. It earns 1 prestige and opens a direct route to your closest port. Upgrade it for 2 more prestige and two-hex reach. Each new round your wharves yield one good and lanterns yield two, plus the harvest bonus.",
        ],
        [
          "Trade and compete",
          "At any island swap two goods for one. The Exchange offers one for one. Offer another captain a trade once per turn. Visiting a rival port pays one matching good if held.",
        ],
        [
          "Deliver orders",
          "Use the orders panel at your own port or an Exchange. Pay the indicated cargo for 3 prestige. A new order replaces it immediately. P1 always belongs to a local player.",
        ],
      ]) {
        el(box, "h4", h);
        el(box, "p", p);
      }
      btn(box, "Back", close, "tw-primary");
    }
    function lobby() {
      const box = panel("Set sail");
      el(
        box,
        "p",
        d.name + "  ·  " + d.goal + " prestige  ·  " + d.rounds + " rounds",
      );
      const a = el(box, "div", "", "tw-flex");
      el(a, "label", "Crews");
      const count = choice(a, ["2 crews", "3 crews", "4 crews"], 1);
      el(a, "label", "Local players");
      const local = choice(
        a,
        ["1 human", "2 humans", "3 humans", "4 humans"],
        0,
      );
      function sync() {
        for (let i = 0; i < 4; i++)
          local.options[i].disabled = i > +count.value + 1;
        local.value = Math.min(+local.value, +count.value + 1);
      }
      count.onchange = sync;
      sync();
      el(
        box,
        "p",
        "Play on one device. Rule-based captains take the remaining seats.",
      );
      btn(
        box,
        "Begin voyage",
        () => {
          state = start(d, +count.value + 2, +local.value + 1);
          undo = [];
          selected = state.players[0].at;
          mode = "port";
          notice = "Your first sail is free. Choose a neighboring island.";
          close();
          render();
          post();
        },
        "tw-primary",
      );
      if (state) btn(box, "Cancel", close);
    }
    function finished() {
      const box = panel(crews[state.winner] + " wins");
      el(box, "p", "Final standings · round " + state.round);
      for (const [i, p] of state.players.entries())
        el(
          box,
          "h4",
          crews[i] +
            "   /   " +
            p.vp +
            " prestige · " +
            p.delivered +
            " orders · " +
            sum(p.cargo) +
            " goods",
        );
      btn(box, "View chart", close);
      btn(box, "Play again", lobby, "tw-primary");
    }
    function pass() {
      const box = panel("Pass to " + crews[state.turn]);
      el(
        box,
        "p",
        "Round " + state.round + " · " + state.actions + " actions available.",
      );
      btn(box, "Take the helm", close, "tw-primary");
    }
    function apply(c) {
      if (busy || !state || state.winner >= 0) return;
      const err = check(d, state, c);
      if (err) {
        notice = err;
        render();
        return;
      }
      if (["offer", "accept", "decline", "end"].includes(c.type)) undo = [];
      else undo.push(structuredClone(state));
      act(d, state, c);
      notice = state.events[0];
      if (c.type === "sail")
        notice = "Arrived at " + label(state.players[state.turn].at) + ".";
      selected = state.players[state.turn].at;
      mode = "port";
      if (state.trade) {
        const a = state.trade;
        if (a.other >= state.humans) {
          const response = policy(d, state);
          act(d, state, response);
          notice = state.events[0];
        } else {
          const box = panel(crews[a.other] + ", accept this trade?");
          el(
            box,
            "p",
            crews[state.turn] +
              " offers " +
              a.qty +
              " " +
              goods[a.give] +
              " for " +
              a.want +
              " " +
              goods[a.take] +
              ".",
          );
          for (const k of ["accept", "decline"])
            btn(
              box,
              k === "accept" ? "Accept" : "Decline",
              () => {
                close();
                apply({ type: k });
              },
              k === "accept" ? "tw-primary" : "",
            );
          return;
        }
      }
      if (c.type === "end") advance();
      else {
        render();
        post();
      }
    }
    function advance() {
      if (state.winner >= 0) {
        busy = false;
        render();
        post();
        finished();
        return;
      }
      if (state.turn < state.humans) {
        busy = false;
        notice = state.events[0];
        selected = state.players[state.turn].at;
        render();
        post();
        if (state.humans > 1) pass();
        return;
      }
      busy = true;
      selected = state.players[state.turn].at;
      notice = crews[state.turn] + " is sailing…";
      render();
      setTimeout(() => {
        if (!root.isConnected) return;
        act(d, state, policy(d, state));
        advance();
      }, 270);
    }
    function action(p, title, cmd, primary = false) {
      const e = check(d, state, cmd);
      const n = btn(p, title, () => apply(cmd), primary ? "tw-primary" : "");
      n.disabled = busy || !!e;
      n.title = e || title;
      return n;
    }
    function cost(p, arr) {
      const row = el(p, "div", "", "tw-flex");
      arr.forEach((n, i) => {
        if (n) icon(row, i, n);
      });
    }
    function trade() {
      const p = state.players[state.turn],
        row = el(right, "div", "", "tw-flex");
      el(row, "label", "Give");
      const give = choice(row, goods, 0);
      const r = el(right, "div", "", "tw-flex");
      el(r, "label", "Receive");
      const take = choice(r, goods, 2);
      const rate = d.tiles[p.at] === 4 ? 1 : 2;
      btn(
        right,
        "Exchange  " + rate + " → 1",
        () => apply({ type: "swap", give: +give.value, take: +take.value }),
        "tw-primary",
      );
      el(right, "h4", "Offer to a crew");
      const other = choice(
        right,
        crews.slice(0, state.players.length),
        state.turn ? 0 : 1,
      );
      other.options[state.turn].disabled = true;
      const qty = choice(row, ["1", "2", "3"], 0),
        want = choice(r, ["1", "2", "3"], 0);
      const stock = el(right, "div");
      other.onchange = () => {
        stock.replaceChildren();
        cost(stock, state.players[+other.value].cargo);
      };
      other.onchange();
      btn(right, "Propose trade", () =>
        apply({
          type: "offer",
          give: +give.value,
          take: +take.value,
          qty: +qty.value + 1,
          want: +want.value + 1,
          other: +other.value,
        }),
      ).disabled = state.swapped;
      el(
        right,
        "p",
        "Quantities apply to crew offers only. One proposal per turn.",
      );
    }
    function render() {
      paint();
      if (!state) return;
      const s = state,
        p = s.players[s.turn],
        at = p.at;
      nav.replaceChildren();
      left.replaceChildren();
      right.replaceChildren();
      lower.replaceChildren();
      sub.textContent =
        d.name +
        "   /   Round " +
        s.round +
        " of " +
        d.rounds +
        (s.lastRound ? "   ·   FINAL" : "");
      btn(nav, "Rules", guide).disabled = busy;
      btn(nav, "New match", lobby).disabled = busy;
      el(left, "h4", "Race to " + d.goal + " prestige");
      for (const [i, q] of s.players.entries()) {
        const row = el(
          left,
          "div",
          "",
          "tw-crew" + (i === s.turn ? " active" : ""),
        );
        const l = el(row, "div", "", "tw-flex");
        const dot = el(l, "canvas");
        dot.width = dot.height = 12;
        const g = dot.getContext("2d");
        g.fillStyle = colors[i];
        g.fillRect(0, 0, 12, 12);
        el(l, "strong", crews[i]);
        el(l, "b", q.vp + " ◆");
        el(
          row,
          "small",
          (i < s.humans ? "Local" : "Auto") +
            " · " +
            s.owner.filter((v) => v === i).length +
            " ports · " +
            q.delivered +
            " orders",
        );
      }
      el(left, "h4", "Current harvest");
      const bonus = el(left, "div", "", "tw-flex");
      art(bonus, tide(d, s));
      el(bonus, "b", goods[tide(d, s)] + "  +1");
      el(left, "h4", "Ship’s log");
      for (const msg of s.events.slice(0, 5)) el(left, "p", msg);
      const turn = el(right, "div", "", "tw-flex");
      el(turn, "h2", crews[s.turn]);
      el(turn, "b", s.actions + " AP");
      const cargo = el(right, "div", "", "tw-cargo");
      p.cargo.forEach((n, i) => icon(cargo, i, n));
      const tabs = el(right, "div", "", "tw-tabs");
      for (const k of ["port", "trade", "orders"])
        btn(
          tabs,
          k[0].toUpperCase() + k.slice(1),
          () => {
            mode = k;
            render();
          },
          mode === k ? "tw-selected" : "",
        );
      if (mode === "port") {
        el(right, "h4", label(selected) + "  ·  " + names[d.tiles[selected]]);
        if (selected !== at) {
          const err = check(d, s, { type: "sail", to: selected });
          el(
            right,
            "p",
            err ||
              (s.owner[selected] >= 0
                ? "Port of " + crews[s.owner[selected]]
                : "Open landing"),
          );
          action(
            right,
            s.sailed ? "Sail · 1 AP" : "Sail · free",
            { type: "sail", to: selected },
            true,
          );
          btn(right, "Back to ship", () => {
            selected = at;
            render();
          });
        } else {
          el(
            right,
            "p",
            s.sailed
              ? "Extra sail costs 1 AP."
              : "First sail free. Select a lit island.",
          );
          action(
            right,
            "Gather   +" + (d.tiles[at] === tide(d, s) ? 3 : 2) + " goods",
            { type: "harvest" },
            true,
          );
          action(right, "Build wharf   +1 ◆", { type: "build" });
          cost(right, recipes[0]);
          action(right, "Light lantern   +2 ◆", { type: "light" });
          cost(right, recipes[1]);
        }
      } else if (mode === "trade") trade();
      else {
        el(right, "p", "Deliver at your port or the Exchange.");
        s.market.forEach((n, index) => {
          action(
            right,
            contracts[n][0] + "   +3 ◆",
            { type: "deliver", index },
            true,
          );
          cost(right, contracts[n].slice(1));
        });
      }
      if (s.winner < 0) {
        const row = el(right, "div", "", "tw-flex tw-end");
        btn(row, "Undo", () => {
          state = undo.pop();
          selected = state.players[state.turn].at;
          notice = "Action undone";
          render();
          post();
        }).disabled = busy || !undo.length;
        action(row, "End turn", { type: "end" }, true);
      } else btn(right, "Standings", finished, "tw-primary");
      el(lower, "span", notice || s.events[0]);
      right.inert = busy;
    }
    function locate(e) {
      const b = board.getBoundingClientRect();
      return hit(
        ((e.clientX - b.left) * 900) / b.width,
        ((e.clientY - b.top) * 720) / b.height,
      );
    }
    board.onpointermove = (e) => {
      const i = locate(e);
      if (hover !== i) {
        hover = i;
        paint();
        board.title = i < 0 ? "" : label(i) + " · " + names[d.tiles[i]];
      }
    };
    board.onpointerleave = () => {
      hover = -1;
      paint();
    };
    board.onclick = (e) => {
      const i = locate(e);
      if (i < 0 || !state || busy) return;
      selected = i;
      mode = "port";
      notice = label(i) + " · " + names[d.tiles[i]];
      render();
    };
    paint();
    if (restore) {
      state = restore;
      selected = state.players[state.turn].at;
      render();
      close();
      if (state.winner >= 0) finished();
    } else lobby();
  }
  return {
    goods,
    names,
    colors,
    crews,
    chart,
    validate,
    start,
    check,
    act,
    policy,
    range,
    hit,
    xy,
    draw,
    sprite,
    defaultArt,
    mount,
    label,
  };
}
const Tide = makeTide();
if (typeof module !== "undefined") module.exports = Tide;
const tideStyle = `
*{box-sizing:border-box}body{margin:0;background:#0b2132;color:#fff4d8;font:14px system-ui}
.tw{max-width:1700px;margin:auto;padding:0 12px}
header,nav,.tw-flex,.tw-tabs,.tw-icon{display:flex;align-items:center;gap:7px}
header{height:56px;border-bottom:1px solid #446077;gap:18px}
header strong{font:italic bold 27px Georgia;color:#ffdc91;letter-spacing:-.8px}
header span,small,p,footer{font-size:12px;color:#b1cccf;line-height:1.55}
nav{margin-left:auto}
.tw-grid{display:grid;grid-template-columns:clamp(164px,16vw,244px) minmax(0,1fr) clamp(230px,22vw,328px);gap:12px;padding:12px 0}
aside,section{background:#112e43;border:1px solid #305065;border-radius:12px;padding:14px}
aside{max-height:calc(100vh - 82px);overflow:auto;scrollbar-width:thin}
main{align-self:center;min-width:0}main canvas{display:block;width:min(100%,calc((100vh - 128px)*1.25));margin:auto;border-radius:14px;cursor:pointer}
h2{font:bold 26px Georgia;margin:0 0 8px}h4{letter-spacing:1.1px;font-size:11px;text-transform:uppercase;color:#efcb8d;margin:19px 0 9px}h4:first-child{margin-top:0}
button,select{background:#20415b;border:1px solid #ffffff20;color:#fff5da;padding:9px 10px;font:600 12px system-ui;border-radius:7px;cursor:pointer}
button:hover{background:#325775}button:disabled{opacity:.42;cursor:default}
.tw-primary{color:#102a40;background:#ffcf77}.tw-primary:hover{background:#ffe5a0}
.tw-crew{padding:10px 6px;border-bottom:1px solid #ffffff14}.tw-crew.active{background:#1b4058;border-radius:7px}
.tw-flex{margin:6px 0;flex-wrap:wrap}.tw-flex>b{margin-left:auto}
.tw-flex canvas,.tw-icon canvas{image-rendering:pixelated}
.tw-icon{gap:4px;padding-right:4px}
.tw-cargo{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.tw-cargo .tw-icon{padding:5px 10px;border-radius:7px;background:#0b2235;font-size:18px}
.tw-tabs{gap:2px;margin:14px 0 10px;padding-bottom:8px;border-bottom:1px solid #ffffff20}
.tw-tabs button{flex:1;background:none;border:0;color:#a6c1cb;padding:7px 4px}
.tw-tabs .tw-selected{background:#254860;color:#fff}
aside>button{width:100%;margin:4px 0}
.tw-end{border-top:1px solid #ffffff18;padding-top:12px;margin-top:12px}.tw-end button:last-child{flex:1}
footer{padding:9px;text-align:center;color:#ffdc91}
.tw-shade{position:fixed;inset:0;background:#06162391;display:grid;place-items:center;backdrop-filter:blur(3px)}
.tw-shade[hidden]{display:none}
section{width:min(440px,92vw);padding:26px;box-shadow:0 24px 80px #03172780;max-height:92vh;overflow:auto}
section p{font-size:14px}section button{margin:8px 8px 0 0}
@media(max-width:850px){.tw-grid{grid-template-columns:1fr 222px}.tw-grid aside:first-child{grid-row:2;grid-column:span 2}aside{max-height:none}header span{display:none}}
@media(max-width:540px){.tw-grid{display:flex;flex-direction:column}main{width:100%;order:-2}aside:last-child{order:-1}}
`;
