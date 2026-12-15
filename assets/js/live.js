// Live game data for the Live pages. The game server's public files are copied
// every minute to stats.slothmud.net, which lets pages here read them.
(() => {
  const base = "https://stats.slothmud.net/live/";
  const app = document.getElementById("live-app");
  const status = document.getElementById("live-status");
  if (!app) return;

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };
  const empty = text => make("p", "live-empty", text);
  const number = value => Number(value).toLocaleString();
  // Fetch a file. Its time is when the data last changed in the game.
  let changed = null;
  const get = async (name, type = "text") => {
    const response = await fetch(base + name, { cache: "no-cache" });
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    const modified = Date.parse(response.headers.get("Last-Modified") || "");
    if (Number.isFinite(modified)) changed = Math.max(changed ?? 0, modified);
    return type === "json" ? response.json() : response.text();
  };
  const jsonLines = text => text.split("\n").flatMap(line => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
  // The game's colour codes, like ^c14, \d14 and ^R
  const plain = text => text.replace(/\^c\d+|\\d\d+|\^[A-Za-z]/g, "").replace(/\s+/g, " ").trim();

  const table = (headings, rows, className = "") => {
    const node = make("table", "live-table " + className);
    const head = make("thead");
    const headRow = make("tr");
    for (const heading of headings) {
      const cell = make("th", heading.numeric ? "live-num" : "", heading.label ?? heading);
      headRow.append(cell);
    }
    head.append(headRow);
    const body = make("tbody");
    for (const row of rows) {
      const tr = make("tr");
      row.forEach((value, i) => {
        const cell = make("td", headings[i].numeric ? "live-num" : "");
        cell.append(value instanceof Node ? value : document.createTextNode(value ?? ""));
        tr.append(cell);
      });
      body.append(tr);
    }
    node.append(head, body);
    // Wide tables scroll sideways on small screens instead of squeezing
    const scroll = make("div", "live-scroll");
    scroll.append(node);
    return scroll;
  };

  // Tabs inside a page, like the continents or spells, skills and songs.
  // The choice is kept in the URL so it can be bookmarked.
  const choices = (param, options, current, onChange) => {
    const box = make("div", "live-choices");
    for (const [value, label] of options) {
      const button = make("button", "", label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(value === current));
      button.addEventListener("click", () => {
        const url = new URL(location.href);
        url.searchParams.set(param, value);
        history.replaceState(null, "", url);
        onChange(value);
      });
      box.append(button);
    }
    return box;
  };
  const chosen = (param, options) => {
    const value = new URLSearchParams(location.search).get(param);
    return options.some(([key]) => key === value) ? value : options[0][0];
  };

  const views = {
    async who() {
      const who = await get("who.json", "json");
      const players = who.players || [];
      const count = who.visible ?? players.length;
      let summary = `${count} visible ${count === 1 ? "player" : "players"}`;
      if (who.highest) summary += `, ${who.highest} at most since the last reboot`;
      const rows = [];
      for (const imm of who.immortals || []) rows.push([imm.name, make("span", "live-levels", imm.rank), imm.title]);
      for (const player of players) {
        const name = make("span", "", player.name);
        if (player.reborn) name.append(" ", make("span", "live-reborn", "Reborn"));
        rows.push([name, make("span", "live-levels", player.levels), player.title]);
      }
      return { nodes: [make("p", "", summary + "."), rows.length ? table(["Name", "Levels", "Title"], rows, "live-who") : empty("Nobody is visible right now.")] };
    },

    async groups() {
      const groups = (await get("groups.json", "json")).groups || [];
      if (!groups.length) return { nodes: [empty("No groups are out right now.")] };
      const box = make("div", "live-groups");
      for (const group of groups) {
        const card = make("div", "live-group");
        card.append(make("div", "live-group-title", group.name));
        card.append(make("div", "live-group-where", `Led by ${group.leader} on ${group.continent}`));
        const list = make("ul");
        for (const member of group.members) {
          const item = make("li", "", member.name + " ");
          item.append(make("span", "live-levels", `(${member.level})`));
          list.append(item);
        }
        card.append(list);
        box.append(card);
      }
      return { nodes: [box] };
    },

    async auctions() {
      const data = await get("auctions.json", "json");
      // "ends" is minutes left when the game wrote the file
      const written = Date.parse(data.updated);
      const sinceWritten = Number.isFinite(written) ? Math.max(0, (Date.now() - written) / 60000) : 0;
      const auctions = (data.auctions || [])
        .map(auction => ({ ...auction, left: auction.ends - sinceWritten }))
        .sort((a, b) => a.left - b.left);
      if (!auctions.length) return { nodes: [empty("Nothing is up for auction right now.")] };
      const gold = value => (value === null || value === undefined ? "" : number(value));
      const rows = auctions.map(auction => {
        const link = make("a", "", auction.item);
        link.href = "https://eq.slothmud.net/?q=" + encodeURIComponent(auction.item);
        return [link, auction.seller, gold(auction.bid), auction.bidder || "", gold(auction.buyout), timeLeft(auction.left)];
      });
      return {
        nodes: [
          make("p", "", "What's for sale at the main auction house, ending soonest first. Click an item to look it up."),
          table(["Item", "Seller", { label: "Bid", numeric: true }, "High bidder", { label: "Buyout", numeric: true }, { label: "Time left", numeric: true }], rows, "live-auctions"),
        ],
      };
    },

    async epics() {
      const epics = ((await get("epics.json", "json")).epics || [])
        .slice().sort((a, b) => a.continent.localeCompare(b.continent) || a.area.localeCompare(b.area));
      if (!epics.length) return { nodes: [empty("No epic creatures are up right now.")] };
      return {
        nodes: [
          make("p", "", "The epic creatures that are up right now, and where to find them."),
          table(["Creature", "Area", "Continent"], epics.map(epic => [epic.name, epic.area, epic.continent]), "live-epics"),
        ],
      };
    },

    async explorers() {
      const text = await get("explorer_board");
      // One grid for all rows, so every bar starts at the same place
      const grid = make("div", "live-explorers");
      let rank = 0;
      for (const line of text.split("\n")) {
        const [name, share] = line.trim().split(/\s+/);
        const value = Number(share);
        if (!name || !Number.isFinite(value)) continue;
        const percent = (value * 100).toFixed(1) + "%";
        const bar = make("span", "live-bar");
        const fill = make("span");
        fill.style.width = percent;
        bar.append(fill);
        grid.append(make("span", "live-rank", `${++rank}.`), make("span", "", name), bar, make("span", "live-levels live-num", percent));
      }
      return { nodes: [make("p", "", "The share of the world each player has explored."), rank ? grid : empty("The explorer board is empty.")] };
    },

    async server() {
      const text = await get("website_info_file.txt");
      const find = pattern => (text.match(pattern) || [])[1];
      const times = pattern => {
        const match = text.match(pattern);
        return match ? { min: match[1], avg: match[2], max: match[3] } : null;
      };
      const started = find(/Start time was:\s*(.+)/)?.trim();
      const now = find(/Current time is:\s*(.+)/)?.trim();
      const load = Number(find(/5 minute average processor load:\s*([\d.]+)/));
      const player = times(/Player min\/av\/max response times \(msec\):\s*(\d+)\/(\d+)\/(\d+)/);
      const mob = times(/Mob\/Room min\/av\/max response times \(msec\):\s*(\d+)\/(\d+)\/(\d+)/);

      const facts = make("dl", "live-facts");
      const fact = (label, value) => {
        if (value === undefined || value === null || value === "") return;
        facts.append(make("dt", "", label));
        const detail = make("dd");
        detail.append(value instanceof Node ? value : document.createTextNode(value));
        facts.append(detail);
      };
      fact("Version", find(/SLOTH MUD version (\S+)/));
      fact("Up since", started && `${started} (server time)`);
      fact("Uptime", started && now && uptime(started, now));
      if (Number.isFinite(load)) {
        const meter = make("span", "live-meter");
        const bar = make("span", "live-bar");
        const fill = make("span");
        fill.style.width = Math.min(load, 100) + "%";
        bar.append(fill);
        meter.append(bar, make("span", "live-levels", `${load}%`));
        fact("CPU load (5 minutes)", meter);
      }
      const ms = t => t && `${t.avg} ms on average (fastest ${t.min}, slowest ${t.max})`;
      fact("Player response", ms(player));
      fact("Mob and room response", ms(mob));

      const world = make("dl", "live-facts");
      for (const [label, pattern] of [
        ["Characters", /Chars in character_list:\s*(\d+)/],
        ["Objects", /Objs in object_list:\s*(\d+)/],
        ["Kinds of creature", /distinct creatures in world:\s*(\d+)/],
        ["Kinds of object", /distinct objects in world:\s*(\d+)/],
        ["Rooms", /rooms within the world:\s*(\d+)/],
      ]) {
        const value = find(pattern);
        if (value) world.append(make("dt", "", label), make("dd", "", number(value)));
      }

      const bonuses = text.split(/What specials or extras are turned on at this time\?/)[1]?.split("\n").map(plain).filter(Boolean) || [];
      const list = make("ul", "live-bonuses");
      for (const bonus of bonuses) list.append(make("li", "", bonus));

      const lag = make("p");
      const link = make("a", "", "Lag over the last 72 hours");
      link.href = "https://stats.slothmud.net/";
      lag.append(link);

      return {
        nodes: [
          facts, lag,
          make("h2", "", "Today's bonuses"), bonuses.length ? list : empty("No bonuses are on right now."),
          make("h2", "", "The world right now"), world,
        ],
      };
    },

    async creatures() {
      const boards = [["bh", "Thordfalan"], ["ah", "Thule"], ["island", "The Island"], ["ss", "Niebelung"], ["lyme", "Lyme"], ["vk", "Valkyre"]];
      const current = chosen("c", boards);
      const text = await get(`${current}_mobs.txt`);
      const lines = text.replace(/\r/g, "").split("\n");
      const header = lines.find(line => /Creature\s+Home\s+Kills/.test(line)) || "";
      const homeAt = header.indexOf("Home");
      const rows = [];
      for (const line of lines) {
        const match = line.match(/^\s*(\d+)\s+(.*?)\s+(\d+)\s*$/);
        if (!match || homeAt < 0) continue;
        const start = line.indexOf(match[2]);
        const creature = line.slice(start, homeAt).trim();
        const home = line.slice(homeAt).replace(/\s+\d+\s*$/, "").trim();
        rows.push([match[1], creature, home, number(match[3])]);
      }
      const title = (lines.find(line => /deadliest creatures/i.test(line)) || "").trim();
      const nodes = [
        choices("c", boards, current, () => refresh()),
        make("p", "", title ? `${title}, by players killed.` : ""),
        rows.length ? table([{ label: "#", numeric: true }, "Creature", "Home", { label: "Kills", numeric: true }], rows, "live-creatures") : empty("This board is empty."),
      ];
      // The board ends with a line like "You better watch out, ..."
      const footer = [...lines].reverse().find(line => line.trim() && !/^\s*\d/.test(line) && !/^-+$/.test(line.trim()) && line !== header && !/deadliest creatures/i.test(line));
      if (footer) nodes.push(make("p", "live-empty", footer.trim()));
      return { nodes };
    },

    async spells() {
      const kinds = [["spells", "Spells"], ["skills", "Skills"], ["songs", "Songs"]];
      const current = chosen("t", kinds);
      const file = { spells: "spellstats.json", skills: "skillstats.json", songs: "songstats.json" }[current];
      const rows = jsonLines(await get(file));
      let node;
      if (current === "skills") {
        const data = rows.map(row => {
          const success = Number(row.SUCCESS), fail = Number(row.FAIL), total = success + fail;
          return { name: row.NAME, success, fail, failedAc: Number(row.FAILED_AC), total, rate: total ? Math.round((100 * success) / total) + "%" : "" };
        }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
        node = table(
          ["Skill", { label: "Uses", numeric: true }, { label: "Succeeded", numeric: true }, { label: "Failed", numeric: true }, { label: "Failed on armor", numeric: true }, { label: "Success rate", numeric: true }],
          data.map(d => [d.name, number(d.total), number(d.success), number(d.fail), number(d.failedAc), d.rate]),
          "live-spells");
      } else {
        const ways = [["CASTS", "Cast"], ["WANDS", "Wands"], ["STAFFS", "Staffs"], ["SCROLLS", "Scrolls"], ["POTIONS", "Potions"], ["CHARMS", "Charms"]];
        // Leave out ways nothing was used through, like charms for songs
        const used = ways.filter(([key]) => rows.some(row => Number(row[key]) > 0));
        const data = rows.map(row => ({ name: row.NAME, counts: used.map(([key]) => Number(row[key]) || 0) }))
          .map(d => ({ ...d, total: d.counts.reduce((a, b) => a + b, 0) }))
          .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
        const label = current === "songs" ? "Song" : "Spell";
        node = table(
          [label, { label: "Total", numeric: true }, ...used.map(([, name]) => ({ label: name, numeric: true }))],
          data.map(d => [d.name, number(d.total), ...d.counts.map(number)]),
          "live-spells");
      }
      return { nodes: [choices("t", kinds, current, () => refresh()), make("p", "", "How often each one has been used, most used first."), node] };
    },
  };

  function timeLeft(minutes) {
    if (minutes <= 0) return "Ending";
    const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), mins = Math.floor(minutes % 60);
    if (days) return `${days}d ${hours}h`;
    if (hours) return `${hours}h ${mins}m`;
    return `${Math.max(1, mins)}m`;
  }

  function uptime(started, now) {
    // Both times are the game server's clock, like "Wed Dec  2 11:11:29 2026"
    const parse = text => {
      const m = text.match(/(\w{3})\s+(\d+)\s+(\d+):(\d+):(\d+)\s+(\d{4})/);
      if (!m) return NaN;
      const month = "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m[1]) / 3;
      return Date.UTC(+m[6], month, +m[2], +m[3], +m[4], +m[5]);
    };
    const seconds = (parse(now) - parse(started)) / 1000;
    if (!Number.isFinite(seconds) || seconds < 0) return "";
    const days = Math.floor(seconds / 86400), hours = Math.floor((seconds % 86400) / 3600), minutes = Math.floor((seconds % 3600) / 60);
    const part = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    return days ? `${part(days, "day")}, ${part(hours, "hour")}` : `${part(hours, "hour")}, ${part(minutes, "minute")}`;
  }

  const ago = () => {
    if (!changed) return "";
    const seconds = Math.max(0, Math.round((Date.now() - changed) / 1000));
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    let when;
    if (seconds < 90) when = plural(seconds, "second");
    else if (seconds < 5400) when = plural(Math.round(seconds / 60), "minute");
    else if (seconds < 172800) when = plural(Math.round(seconds / 3600), "hour");
    else when = plural(Math.round(seconds / 86400), "day");
    return `Last changed in the game ${when} ago. `;
  };
  const showStatus = () => { status.textContent = ago() + "Checks every minute."; };

  async function refresh() {
    try {
      changed = null;
      const result = await views[app.dataset.view]();
      app.replaceChildren(...result.nodes);
      status.classList.remove("live-error");
      showStatus();
    } catch {
      status.classList.add("live-error");
      status.textContent = "Couldn't reach the game right now. Trying again in a minute.";
    }
  }

  if (!views[app.dataset.view]) return;
  refresh();
  setInterval(refresh, 60000);
  setInterval(() => { if (!status.classList.contains("live-error")) showStatus(); }, 15000);
})();
