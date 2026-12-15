---
title: "Live"
description: "Who's playing SlothMUD right now, the groups out adventuring, and the top explorers."
showDate: false
showAuthor: false
showReadingTime: false
showWordCount: false
showPagination: false
---

<style>
.live-status { font-size: 0.875rem; color: rgb(var(--color-neutral-500)); }
.live-status.live-error { color: #c62828; }
.live-grid { display: grid; gap: 1.5rem; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); }
.live-grid h2 { margin-top: 0; }
article .live-table td, article .live-table th { padding: 0.3rem 0.6rem; vertical-align: top; }
.live-levels { font-family: ui-monospace, Consolas, monospace; font-size: 0.85em; white-space: nowrap; }
.live-table td:first-child { white-space: nowrap; }
@media (max-width: 640px) {
  .live-table .live-levels { white-space: normal; }
  article .live-table td, article .live-table th { padding: 0.3rem 0.35rem; }
}
.live-reborn { font-size: 0.75em; padding: 0 0.35rem; border-radius: 0.3rem; background: rgba(var(--color-primary-500), 0.15); }
.live-group { margin-bottom: 1rem; padding: 0.6rem 0.9rem; border: 1px solid rgba(var(--color-neutral-400), 0.5); border-radius: 0.5rem; }
.live-group-title { font-weight: 700; }
.live-group-where { font-size: 0.875rem; color: rgb(var(--color-neutral-500)); }
.live-group ul { margin: 0.3rem 0 0; padding-left: 1.2rem; }
.live-explorers { padding-left: 1.6rem; }
.live-explorers li { display: flex; gap: 0.6rem; align-items: center; }
.live-bar { flex: 1; height: 0.45rem; border-radius: 0.3rem; background: rgba(var(--color-neutral-400), 0.3); overflow: hidden; }
.live-bar span { display: block; height: 100%; background: #bd4d28; }
html.dark .live-bar span { background: #ec835d; }
.live-empty { font-style: normal; color: rgb(var(--color-neutral-500)); }
</style>

<p class="live-status" id="live-status">Loading…</p>

<h2 id="online">Who's online</h2>
<div id="live-who"></div>

<div class="live-grid">
<section>
<h2 id="groups">Groups</h2>
<div id="live-groups"></div>
</section>
<section>
<h2 id="explorers">Top explorers</h2>
<ol class="live-explorers" id="live-explorers"></ol>
</section>
</div>

<script>
  // Live game data, copied from the game server every minute to stats.slothmud.net
  document.addEventListener("DOMContentLoaded", () => {
    const base = "https://stats.slothmud.net/live/";
    const status = document.getElementById("live-status");
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const empty = text => make("p", "live-empty", text);

    const showWho = who => {
      const box = document.getElementById("live-who");
      box.replaceChildren();
      const players = who.players || [];
      const count = who.visible ?? players.length;
      let summary = `${count} visible ${count === 1 ? "player" : "players"}`;
      if (who.highest) summary += `, ${who.highest} at most since the last reboot`;
      box.append(make("p", "", summary + "."));

      const table = make("table", "live-table");
      table.innerHTML = "<thead><tr><th>Name</th><th>Levels</th><th>Title</th></tr></thead>";
      const body = make("tbody");
      for (const imm of who.immortals || []) {
        const row = make("tr");
        row.append(make("td", "", imm.name), make("td", "live-levels", imm.rank), make("td", "", imm.title));
        body.append(row);
      }
      for (const player of players) {
        const row = make("tr");
        const name = make("td", "", player.name);
        if (player.reborn) name.append(" ", make("span", "live-reborn", "Reborn"));
        row.append(name, make("td", "live-levels", player.levels), make("td", "", player.title));
        body.append(row);
      }
      table.append(body);
      if (body.children.length) box.append(table);
    };

    const showGroups = groups => {
      const box = document.getElementById("live-groups");
      box.replaceChildren();
      if (!groups.length) {
        box.append(empty("No groups are out right now."));
        return;
      }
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
    };

    const showExplorers = text => {
      const list = document.getElementById("live-explorers");
      list.replaceChildren();
      for (const line of text.split("\n")) {
        const [name, share] = line.trim().split(/\s+/);
        const value = Number(share);
        if (!name || !Number.isFinite(value)) continue;
        const percent = (value * 100).toFixed(1) + "%";
        const item = make("li");
        const bar = make("span", "live-bar");
        const fill = make("span");
        fill.style.width = percent;
        bar.append(fill);
        item.append(make("span", "", name), bar, make("span", "live-levels", percent));
        list.append(item);
      }
    };

    const ago = iso => {
      const seconds = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
      return seconds < 90 ? `${seconds} seconds ago` : `${Math.round(seconds / 60)} minutes ago`;
    };

    let updated = null;
    const showStatus = () => {
      if (updated) status.textContent = `Updated ${ago(updated)}. Refreshes every minute.`;
    };

    const load = async () => {
      try {
        const [live, explorers] = await Promise.all([
          fetch(base + "live.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
          fetch(base + "explorer_board", { cache: "no-cache" }).then(r => (r.ok ? r.text() : "")),
        ]);
        showWho(live.who || {});
        showGroups(live.groups || []);
        showExplorers(explorers);
        updated = live.updated;
        status.classList.remove("live-error");
        showStatus();
      } catch {
        status.classList.add("live-error");
        status.textContent = "Couldn't reach the game right now. Trying again in a minute.";
      }
    };

    load();
    setInterval(load, 60000);
    setInterval(showStatus, 15000);
  });
</script>
