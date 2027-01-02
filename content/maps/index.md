---
title: "Maps"
description: "SlothMUD area maps and how to get to them."
showDate: false
showAuthor: false
showReadingTime: false
showWordCount: false
showPagination: false
---

<style>
article th:first-child { min-width: 8rem; }
article td:last-child { overflow-wrap: anywhere; }
.hide-run-dots .run-dot { display: none; }
/* Same orange as the Find button on the equipment site */
.run-dot-toggle { padding: 0.2rem 0.8rem; border: 1px solid #bd4d28; border-radius: 0.4rem; background: #bd4d28; color: #fff; font-size: inherit; font-weight: 700; cursor: pointer; margin-right: 0.6rem; }
.run-dot-toggle:hover { background: #93391e; border-color: #93391e; }
html.dark .run-dot-toggle { background: #ec835d; border-color: #ec835d; }
html.dark .run-dot-toggle:hover { background: #d9714c; border-color: #d9714c; }
/* Continent index in columns */
.article-content > ul:first-of-type { columns: 9rem; column-gap: 2rem; }
.article-content > ul:first-of-type li { margin: 0; break-inside: avoid; }
.run-copy {
  padding: 0.1rem 0.4rem;
  border-radius: 0.4rem;
  background: rgba(var(--color-primary-500), 0.12);
  font-family: ui-monospace, Consolas, monospace;
  font-size: 0.9em;
  line-height: 1.9;
  cursor: copy;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.run-copy:hover, .run-copy:focus-visible { background: rgba(var(--color-primary-500), 0.25); outline: none; }
.run-copy.copied { background: rgba(34, 197, 94, 0.3); }
.area-map { margin-bottom: 2rem; }
.area-map img { max-width: 100%; margin: 0.5rem 0; background: #fff; }
</style>

<div class="area-map" hidden></div>

<script>
  // ?area=32 shows the map of area 32, the ZONE VNUM in msdp.CHARACTER_LOCATION.
  // Clients can read /maps/areas.json themselves: the first map is the default.
  document.addEventListener("DOMContentLoaded", async () => {
    const area = new URLSearchParams(location.search).get("area");
    if (!area) return;
    const box = document.querySelector(".area-map");
    const add = (parent, tag, props) => parent.appendChild(Object.assign(document.createElement(tag), props));
    const url = file => "/maps/" + file.split("/").map(encodeURIComponent).join("/");
    box.hidden = false;
    let areas;
    try {
      const reply = await fetch("/maps/areas.json");
      if (!reply.ok) throw new Error(reply.status);
      areas = await reply.json();
    } catch {
      add(box, "p", { textContent: "The map list could not be loaded." });
      return;
    }
    const found = Object.hasOwn(areas, area) ? areas[area] : null;
    if (!found) {
      add(box, "p", { textContent: `There is no map for area ${area} yet.` });
      return;
    }
    const [first, ...others] = found.maps;
    add(box, "h2", { textContent: found.name });
    // The run comes from the map's row in the tables below
    const run = [...document.querySelectorAll("article td:first-child a")]
      .filter(a => found.maps.some(map => decodeURIComponent(a.pathname) === "/maps/" + map.file))
      .map(a => a.closest("tr").lastElementChild)
      .find(cell => cell.textContent.trim());
    if (run) add(box, "p", { textContent: "Run: " }).append(...run.cloneNode(true).childNodes);
    const link = add(box, "a", { href: url(first.file) });
    add(link, "img", { src: url(first.file), alt: `Map of ${found.name}` });
    if (first.credit) add(box, "p", { textContent: `Map by ${first.credit}` });
    if (others.length) {
      const more = add(box, "p", { textContent: "Other maps: " });
      others.forEach((map, i) => {
        if (i) more.append(", ");
        add(more, "a", { href: url(map.file), textContent: map.title });
        if (map.credit) more.append(` by ${map.credit}`);
      });
    }
  });
</script>

<button type="button" class="run-dot-toggle" hidden>Hide the . before runs</button> Clicking a run will copy it.

<script>
  // Runs are shown in boxes that copy to the clipboard when clicked. Notes in
  // parentheses, like (Need Fly), stay outside the boxes and aren't copied.
  // Some players type runs with a leading "." (the speedwalk prefix) and some
  // don't: the button shows or hides it, ?dots=off or ?dots=on keeps the choice
  // in a bookmark, and the copied text matches what's shown.
  document.addEventListener("DOMContentLoaded", () => {
    const article = document.querySelector("article");
    const button = document.querySelector(".run-dot-toggle");
    const run = /^\.((?:\d*[neswud])+)$/;
    const dotsHidden = () => article.classList.contains("hide-run-dots");

    const makeBox = commands => {
      const box = document.createElement("span");
      box.className = "run-copy";
      box.tabIndex = 0;
      box.setAttribute("role", "button");
      box.title = "Copy this run";
      commands.forEach((command, i) => {
        if (i) box.append("; ");
        const match = command.match(run);
        if (match) {
          const dot = document.createElement("span");
          dot.className = "run-dot";
          dot.textContent = ".";
          box.append(dot, match[1]);
        } else {
          box.append(command);
        }
      });
      box.dataset.commands = JSON.stringify(commands);
      return box;
    };
    const copyRun = async box => {
      const text = JSON.parse(box.dataset.commands).map(c => (dotsHidden() ? c.replace(run, "$1") : c)).join("; ");
      try {
        await navigator.clipboard.writeText(text);
        box.classList.add("copied");
        box.title = "Copied";
        setTimeout(() => { box.classList.remove("copied"); box.title = "Copy this run"; }, 1200);
      } catch {
        box.title = "Could not copy";
      }
    };

    // Listen on the article, so the run above an ?area= map copies too
    article.addEventListener("click", e => { const box = e.target.closest(".run-copy"); if (box) copyRun(box); });
    article.addEventListener("keydown", e => {
      const box = e.target.closest(".run-copy");
      if (box && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); copyRun(box); }
    });

    // Split a cell into steps at ";", keeping links (like an item to use) with their step
    const steps = cell => {
      const out = [[]];
      for (const node of cell.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE) { out[out.length - 1].push(node); continue; }
        node.textContent.split(";").forEach((piece, i) => {
          if (i) out.push([]);
          if (piece) out[out.length - 1].push(document.createTextNode(piece));
        });
      }
      return out
        .map(nodes => ({ nodes, text: nodes.map(n => n.textContent).join("").trim() }))
        .filter(step => step.text);
    };

    for (const cell of article.querySelectorAll("td:last-child")) {
      // Only cells with a run; cells like "recall / gate innkeeper" stay as they are
      if (cell.querySelector("br, strong")) continue;
      const parts = steps(cell);
      const note = /^(\(.*?\)|From [^:]*:)\s*(.*)$/;
      if (!parts.some(s => run.test(s.text.replace(note, "$2")))) continue;
      cell.textContent = "";
      let commands = [];
      const flush = () => { if (commands.length) { cell.append(makeBox(commands), " "); commands = []; } };
      const plain = nodes => { flush(); cell.append(...nodes, "; "); };
      for (const step of parts) {
        if (step.nodes.some(n => n.nodeType !== Node.TEXT_NODE)) {
          // A step with a link stays as normal text, outside the boxes
          plain(step.nodes.map(n => { if (n.nodeType === Node.TEXT_NODE) n.textContent = n.textContent.trim() ? n.textContent : " "; return n; }));
          continue;
        }
        // Notes, like "(Need Fly)" or "From Balthazar (gatable):", aren't copied
        let text = step.text;
        let m;
        while ((m = text.match(note))) {
          flush();
          const span = document.createElement("span");
          span.className = "run-note";
          span.textContent = m[1];
          cell.append(span, " ");
          text = m[2];
        }
        if (text) commands.push(text);
      }
      flush();
    }

    const apply = hidden => {
      article.classList.toggle("hide-run-dots", hidden);
      button.textContent = hidden ? "Show the . before runs" : "Hide the . before runs";
    };
    apply(new URLSearchParams(location.search).get("dots") === "off");
    button.hidden = false;
    button.addEventListener("click", () => {
      const hidden = !dotsHidden();
      apply(hidden);
      const url = new URL(location.href);
      url.searchParams.set("dots", hidden ? "off" : "on");
      history.replaceState(null, "", url);
    });
  });
</script>

- <a href="#ah-maps">AH Maps</a>
- <a href="#bh-maps">BH Maps</a>
- <a href="#eu-maps">EU Maps</a>
- <a href="#is-maps">IS Maps</a>
- <a href="#ly-maps">LY Maps</a>
- <a href="#se-maps">SE Maps</a>
- <a href="#ss-maps">SS Maps</a>
- <a href="#vk-maps">VK Maps</a>

## AH Maps
| Area | Run |
| --- | --- |
| [Aisholm Town](maproom/AH_Aisholm_Town.png) | **recall** <br/> gate innkeeper-goodwife |
| [Air Plane](maproom/AH_Air_Plane.png) | .n2wn2wse2s; open crack; .w5u2w; open lens; enter lens; .dnesen2e3sen; flee east; .nen4ene2n; unlock door n; open door n; .2nw; climb staircase; .3e3s; open conduit e; .e |
| [Akasha's Temple](maproom/AH_Akasha's_Temple.png) | .6n2wn2wn2w4ununun; 3enun2w3u6su |
| [Alana's Temple](maproom/AH_Alana's_Temple.png) | .6nwnw |
| [Castle Black](maproom/AH_Castle_Black.png) | use [invitation](https://eq.slothmud.net/?q=castle+black+invitation) on Thule |
| [Castle Roogna](maproom/AH_Castle_Roogna.png) | .3w; open furs; .2w |
| [Castle Zodiac](maproom/AH_Castle_Zodiac.png) | .n5es3ene4n3e |
| [Cemetery of Sheol](maproom/AH_Cemetery_of_Sheol.png) | .6n2wn2wn2w4ununun2wun |
| [Chaeston Tower](maproom/AH_Chaeston_Tower.png) | .6nwn2wnd; taste chalice; .2wd3nwn |
| [City of Ice](maproom/AH_City_of_Ice.png) | .3nw |
| [Cleric's Tower](maproom/AH_Cleric's_Tower.png) | .2w3s2e4s10w |
| [Crypt, The](maproom/AH_Crypt,_The.png) | .6nwn2wnd; taste chalice; .2wd3n4w13n4w |
| [Dao Citadel, The](maproom/AH_Dao_Citadel,_The.png) | 1s of Earth Guardian in Earth Plane |
| [Dark Chasm](maproom/AH_Dark_Chasm.png) | .n5es3ene8nen |
| [Dark Dreams](maproom/AH_Dark_Dreams.png) | .1n5es; open gate; .ses; stare Elzeard |
| [Deep Seam](maproom/AH_Deep_Seam.png) | recite [plaid](https://eq.slothmud.net/?q=plaid+tartan+scroll); .sed; jump river; flee s; .d; flee s; flee w; .d; flee s; flee w; .dws |
| [Diabolan Valley Encampment](maproom/AH_Diabolan_Valley_Encampment.png) | .6nwn2wnd; taste chalice; .2wd7n2e2n2w6nund4n2dnd7n |
| [Diabolan-Sardaukar Citadel, The](maproom/AH_Diabolan-Sardaukar_Citadel,_The.png) | .6nwn2wnd; taste chalice; .2wd7n2e2n2w6nund4n2dnd7n; open gate; .8n; open gate; n |
| [Drakkan Forest](maproom/AH_Drakkan_Forest.png) | .nwwnwwsess; open crack; .w5uww; open lens; .nd6n3e |
| [Earth Plane](maproom/AH_Earth_Plane.png) | .n2wn2wse2s; open crack; .w5u2w; open lens; enter lens; .dnesen2e3sen; flee east; .nen4ene2n; unlock door n; open door n; .2nw; climb staircase; .w2nd; open conduit; enter conduit |
| [Elk Meadows](maproom/AH_Elk_Meadows.png) | .n5es2e |
| [Ethereal Plane](maproom/AH_Ethereal_Plane.png) | .n2wn2wse2s; open crack; .w5u2w; open lens; enter lens; .dnesen2e3sen; flee east; .nen4ene2n; unlock door n; open door n; .2nw; climb staircase |
| [Fire Plane](maproom/AH_Fire_Plane.png) | .n2wn2wse2s; open crack; .w5u2w; open lens; enter lens; .dnesen2e3sen; flee east; .nen4ene2n; unlock door n; open door n; .2nw; climb staircase; .wsww; op conduit; .d |
| [Forest of Grimm](maproom/AH_Forest_of_Grimm.jpg) |  |
| [Forest of the Damned](maproom/AH_Forest_of_the_Damned.png) | .6n2wn2wn2w4ununun2wu4ne2ue3u |
| [Formian Colony](maproom/AH_Formian_Colony.jpg) | .6nwn2wnd; taste chalice; flee east; .sd; flee east; .ne |
| [Frozen Tundra](maproom/AH_Frozen_Tundra.png) | .6nwnwwnd; taste chalice; .2wd3n4w15nw |
| [Gossameringue-on-the-Scuttleteau](maproom/AH_Gossameringue-on-the-Scuttleteau.png) | (Need Fly) .6nw2uwdesdw2usun; cast \'dispel magic\' mirage; .unes2dndsdsd; open slab; .d |
| [Hellwell](maproom/AH_Hellwell.png) | .6nwn2enwnwne; climb up; .nw4n5esd3enwune |
| [Herbalist Isle](maproom/AH_Herbalist_Isle.png) | .2w3s2e4s9wn11wn |
| [Herbalist Isle II](maproom/AH_Herbalist_Isle_II.png) | .2w3s2e4s9wn11wn8nw3nwne2n5d7n |
| [Highlands, The](maproom/AH_Highlands,_The.png) | .2w3s2e2s2e |
| [Hive, The](maproom/AH_Hive,_The.png) | (No Fly) .2w3s2e2s4eds2e2s3e |
| [Ice Mountain](maproom/AH_Ice_Mountain.png) | .4n |
| [Iceglen](maproom/AH_Iceglen.png) | .6nwu |
| [Icy Mountain Trail, An](maproom/AH_An_Icy_Mountain_Trail.png) | .6nwn4nd; taste chalice; .2wd4n |
| [Judge's Temple](maproom/AH_Judge's_Temple.png) | .2n2es |
| [Kingdom Of Luilekkerland](maproom/AH_Kingdom_Of_Luilekkerland.jpg) <br/>   [Kingdom Of Luilekkerland 02](maproom/AH_Kingdom_Of_Luilekkerland_02.jpg) | .3w; open furs; .6wn2uwndwnenen4e |
| [Manor of Princess Fisica, The](maproom/AH_Manor_of_Princess_Fisica,_The.png) | .6n2wn2wn2w4u1nunun3d5n |
| [Mercurial Woods](maproom/AH_Mercurial_Woods.png) | .6nwn2wnd; taste chalice; .2wd3n4w11n; flee east; .n; open thicket; .2nws9wu5w; turn dial emerald; put emerald tiara |
| [Mountain Trail, The](maproom/AH_Mountain_Trail,_The.png) | .6w2wn2wn2n |
| [Negative Energy Plane](maproom/AH_Negative_Energy_Plane.png) | .n2wn2wse2s; open crack; .w5u2w; open lens; .ndn3e; open door n; .2nu4w4s4e4nu4w4s3e; open door; .2s; pick field d; open field d; .d; open door n; .n2dw; climb staircase; .2e2sde; pick conduit; open conduit; .d |
| [Nordik Trek, The](maproom/AH_Nordik_Trek,_The.png) | .6nwn2enwnwne; climb up; .nw4n |
| [Onyx Tower](maproom/AH_Onyx_Tower.png) | .nwwnwwsess; open crack; .w5uww; open lens; .nd6n3e; open gate; .ensnsnu3ed4e3se; open gate; .e2ue3d3e; pick northgate; op northgate; .n; push glyph; .s; open southgate; .s; push disk; .ne |
| [Penguin Vale](maproom/AH_Penguin_Vale.png) | .n2wn |
| [Positive Energy Plane](maproom/AH_Positive_Energy_Plane.png) | From solar in Ether: open conduit up; .u |
| [Raven Glade](maproom/AH_Raven_Glade.png) | .6nwn2wnd; taste chalice; .2wd3nwnw2nw; flee n; .2s2wsw; open thicket; .2nws5w |
| [Ruins of the High Tower](maproom/AH_Ruins_of_the_High_Tower.png) | .n2wn2wse2s; open crack; .w5u2w; open lens |
| [Sakura Garden, The](maproom/AH_Sakura_Garden,_The.png) | .2w3s2e2sw |
| [Shadow Dale](maproom/AH_Shadow_Realm.png) | .nwwnwwsess; open crack; .w5uww; open lens; .nd6n3e; open gate; .ensnsnu3ed4e3se; open gate; .e2ue3d3e; pick northgate; op northgate; .n; crawl path; |
| [Shadow Realm](maproom/AH_Shadow_Realm.png) | .nwwnwwsess; open crack; .w5uww; open lens; .nd6n3e; open gate; .ensnsnu3ed4e3se; open gate; .e2ue3d3e; pick northgate; op northgate; .n; crawl path; .7n |
| [Summit of Mount Mordin, The](maproom/AH_Summit_of_Mount_Mordin,_The.png) | .n5es3ene8nwnn |
| [Temple of Mnemosyne](maproom/AH_TempleOfMnem.png) | .3w; open furs; .5wn2uwndwnenen9en2enwn2w3n |
| [Thule Beach](maproom/AH_Thule_Beach.png) |  |
| [Titan's Isle](maproom/AH_Titan's_Isle.png) | .3e3s3w4s4ws |
| [Unseen University](maproom/AH_Unseen_University.png) | .6nwn2enwnwne; climb up; .nw4ne; open slab n; .n |
| [Village of Sheol 01](maproom/AH_Village_of_Sheol_01.jpg) | .6n2wn2wn2w4ununund |
| [Water Plane](maproom/AH_Water_Plane.png) | .n2wn2wse2s; open crack; .w5u2w; open lens; enter lens; .dnesen2e3sen; flee east; .nen4ene2n; unlock door n; open door n; .2nw; climb staircase; .3wu; open conduit; .e |
| [Yooper's Logging Camp](maproom/AH_Yooper's_Logging_Camp.png) | .n2w2n |
| [Zwolfs](maproom/AH_Zwolfs.png) | .6nwn2en3e2e; open pen; .e |
| [OLD AH Village of Sheol 01](maproom/OLD_AH_Village_of_Sheol_01.png) |  |

## BH Maps
| Area | Run |
| --- | --- |
| [Bal Harbor Town](maproom/BH_Bal_Harbor_Town.png) | **recall** <br/> gate innkeeper-shayne |
| [Asylum, The](maproom/BH_Asylum,_The.png) | .4e5n3e |
| [Bal Harbor Army Encampment](maproom/BH_Bal_Harbor_Army_Encampment.png) | .4e6n |
| [Blood Requiem](maproom/BH_Blood_Requiem.png) | .13e2s3es2e7sdwne |
| [Castle of the Family Degrance, The](maproom/BH_Castle_of_the_Family_Degrance,_The.png) | .4e8n6e |
| [Catacombs, The](maproom/BH_Catacombs,_The.png) | .13e3s2e2n |
| [Caverns of Matterhorn, The](maproom/BH_Caverns_of_Matterhorn,_The.png) | .12wn4d4nuw2neu |
| [Clouds, The](maproom/BH_Clouds,_The.png) | (Need Fly) .15e3s2u |
| [Crystal Falls](maproom/BH_Crystal_Falls.png) | .4wsw4s |
| [Dark Covenant, The](maproom/BH_Dark_Covenant,_The.png) | .4wsw4sd |
| [Darken Wood](maproom/BH_Darken_Wood_Full.png) | .12wn4d4n2e2se |
| [Draconian Lair](maproom/BH_Draconian_Lair.png) | 1e of Tiamat |
| [Draconis Sewers, The](maproom/BH_Draconis_Sewers,_The.png) | .e2s2esd |
| [Dragon Mountain, The](maproom/BH_Dragon_Mountain,_The.png) | (No Fly) .24wn3w3uwsune; (Need Fly); exam gem |
| [Duergar Caverns](maproom/BH_Duergar_Caverns.png) | .e2s2esd2s3es |
| [Eastern Roadway, The](maproom/BH_Eastern_Roadway,_The.png) | .9e |
| [Eden](maproom/BH_Eden.png) | (Need Fly) .15e3s2u2n2eu3e2s2e3u |
| [Emerald Mine, The](maproom/BH_Emerald_Mine,_The.png) | .10w2n5e |
| [Gardens, The](maproom/BH_Gardens,_The.png) | .7e3ne |
| [Gnoll Stockade, The](maproom/BH_Gnoll_Stockade,_The.png) | .4e10nw4n3wn |
| [Goblin Caves, The](maproom/BH_Goblin_Caves,_The.png) | .17e |
| [Graveyard, The](maproom/BH_Graveyard,_The.png) | .13es |
| [Great Northern Road, The](maproom/BH_Great_Northern_Road,_The.png) | .4e9n |
| [Greek Forest, The](maproom/BH_Greek_Forest,_The.png) | .12e6n |
| [Hades](maproom/BH_Hades.png) | .13e3s2en;push tombstone |
| [Heliopolis v2](maproom/BH_Heliopolis_v2.jpg) | .6w2u3sd6s; open door s; .2s3ws; open tapestry s; .s3u; open sun w; .w4u; ride chariot |
| [High Plains](maproom/BH_High_Plains.png) | .13e7s3e |
| [Jake's Temple](maproom/BH_Jake's_Temple.png) | .5w2ses |
| [Jungle, The](maproom/BH_Jungle,_The.png) | .3w |
| [Kara'sa](maproom/BH_Kara'sa.png) | .4e10nw4n3w7n3wn |
| [Kings Bazaar](maproom/BH_Kings_Bazaar.png) | .13e7se5s |
| [Kuo-Toan Hamlet](maproom/BH_Kuo-Toan_Hamlet.png) | (Need Water Breathing) .e3s2es |
| [Lair of the Succubi](maproom/BH_Lair_of_the_Succubi.png) | .13e7sessw; kiss belili |
| [Lair of the Succubi v2](maproom/BH_Lair_of_the_Succubi_v2.webp) | .13e7sessw; kiss belili |
| [Land of the Firenewts](maproom/BH_Land_of_the_Firenewts.png) | .4wsw3se3s |
| [Lycanthropia](maproom/BH_Lycanthropia.png) | .13e2s3es2e3s |
| [Matterhorn Valley](maproom/BH_Matterhorn_Valley.png) | .12wn4d |
| [Moon Temple](maproom/BH_Moon_Temple_Full.png) | .11e4s2e2s2wn2u;enter moonbeams |
| [Nia's Temple](maproom/BH_Nia's_Temple.png) | .4e6n10w |
| [Otters Den](maproom/BH_Otters_Den.png) | .13e5n |
| [Park, The](maproom/BH_Park,_The.png) | .11en |
| [Pirate's Cove, The](maproom/BH_Pirate's_Cove,_The.png) | .e3sw |
| [Quickling Forest, The](maproom/BH_Quickling_Forest,_The.png) | .13e2s |
| [School of Cholemry](maproom/BH_School_of_Cholemry.png) | .w3n |
| [Temple of Krom](maproom/BH_Temple_of_Krom.png) | .4wsw3sw |
| [Temple of Luna](maproom/BH_Temple_of_Luna.png) | .11e3s |
| [Temple of the Sun](maproom/BH_Temple_of_the_Sun.png) | .6w2u3sd6s; open door; .s |
| [Temple of the Sun and Jungle](maproom/BH_Sun_Temple_Jungle.png) | .6w2u3sd6s; open door; .s |
| [Temple of the Wind](maproom/BH_Temple_of_the_Wind.png) | .e3n5e3nenenen |
| [Thordfalan Slavers](maproom/BH_Thordfalan_Slavers.png) | .4e10nw4n4w |
| [Thordfalan Volcano, The](maproom/BH_Thordfalan_Volcano,_The.png) | (No Fly) .25e6neden; open gate; .6e; open gate; .e2ue; climb up; climb up |
| [Thunder Dome Arena](maproom/BH_Thunder_Dome_Arena.png) | .4e10nw4ne |
| [Tomb of The Forever King](maproom/BH_Tomb_of_The_Forever_King.png) | .23w5nu |
| [Town of Drexel, The](maproom/BH_Town_of_Drexel,_The.png) | .25e6neden |
| [Troglodytes](maproom/BH_Troglodytes.png) | .16e3ne2s |
| [Village of the Kobolds, The](maproom/BH_Village_of_the_Kobolds,_The.png) | .w6s |
| [Wagoneer's Camp, The](maproom/BH_Wagoneer's_Camp,_The.png) | .13e4s |
| [Weasel's Den](maproom/BH_Bal_Harbor_Army_Encampment.png) | .4e6n |
| [Westwood](maproom/BH_Westwood.png) | .12w |
| [Witches Domain, The](maproom/BH_Witches_Domain,_The.png) | .16e3nen2e; open bush; .n |

## EU Maps
| Area | Run |
| --- | --- |
| [Abyssal Vortex 01](maproom/EU_Abyssal_Vortex_01.JPG) |  |
| [Avernus 01](maproom/EU_Avernus_01.JPG) |  |
| [Caina 01](maproom/EU_Caina_01.JPG) |  |
| [City of Dis 01](maproom/EU_City_of_Dis_01.JPG) |  |
| [Gehenna 01](maproom/EU_Gehenna_01.JPG) |  |
| [Maladomini 01](maproom/EU_Maladomini_01.JPG) |  |
| [Malbolge 01](maproom/EU_Malbolge_01.JPG) |  |
| [Minauros 01](maproom/EU_Minauros_01.JPG) |  |
| [Nessus 01](maproom/EU_Nessus_01.JPG) |  |
| [Phlegethos 01](maproom/EU_Phlegethos_01.JPG) |  |
| [Planar Nexus](maproom/Eu_Planar_Nexus.jpg) |  |
| [Plane of Air Extension](maproom/Eu_Plane_of_Air_Extension.jpg) |  |
| [Plane of Earth Extension](maproom/Eu_Plane_of_Earth_Extension.jpg) |  |
| [Plane of Fire Extension](maproom/Eu_Plane_of_Fire_Extension.jpg) |  |
| [Plane of Ice 01](maproom/EU_Plane_of_Ice_01.JPG) |  |
| [Plane of Lightning](maproom/Eu_Plane_of_Lightning.jpg) |  |
| [Plane of Magma](maproom/Eu_Plane_of_Magma.jpg) |  |
| [Plane Of Salt](maproom/EU_Plane_Of_Salt.jpg) |  |
| [Plane of Smoke](maproom/Eu_Plane_of_Smoke.jpg) |  |
| [Plane of Water Extension](maproom/Eu_Plane_of_Water_Extension.jpg) |  |
| [Stygia 01](maproom/EU_Stygia_01.JPG) |  |
| [Temporary Continent Image](maproom/Eu_Temporary_Continent_Image.jpg) |  |

## IS Maps
| Area | Run |
| --- | --- |
| [Island, The](maproom/Is_Island,_The.png) | **recall** <br/> gate innkeeper-john |
| [Argosian Wreckage, The](maproom/Is_Argosian_Wreckage,_The.png) | .3esesesenen7es3e2n2enwd |
| [Athenaeum](maproom/Is_Athenaeum.jpg) | .3enenenennwnnw |
| [Canaa and Canaa's Wharf](maproom/Is_Canaa_and_Canaa's_Wharf.png) | .3es3e2n7e2ueu11e7s4eses4e3un |
| [Deemonee Warren](maproom/Is_Deemonee_Warren.png) |  |
| [Elemental School](maproom/Is_Elemental_School.png) | pop a school pass; use pass at Delesor in Thalassas |
| [Enea's Temple](maproom/Is_Enea's_Temple.png) | .3s |
| [Fireworks](maproom/Is_Fireworks.png) | .3eseses2es2uede3sw |
| [Forsaken Swamp](maproom/Is_Forsaken_Swamp.png) | .3enenenen |
| [Ghost Mansion](maproom/Is_Ghost_Mansion.png) | (Need Fly) .3es3e2n7e2ueu12e |
| [Infernite Mines](maproom/Is_Infernite_Mines.png) | pushed into area by lava stream in Undead Midgaard |
| [Irda Sanctuary](maproom/Is_Irda_Sanctuary.png) | .5w6s2w |
| [Jungles of SessInek](maproom/Is_Jungles_of_SessInek.jpg) | (Need Water Breathing) .3es3e2n3e; flee s; .e4se2s2ese3de3sed2s2d; flee d; .eu; open crest; .2s2e3s2e |
| [Kingdom of Jrontauq](maproom/Is_Kingdom_of_Jrontauq.png) | .3enw |
| [L.A.A.A.A.M](maproom/Is_L.A.A.A.A.M.png) | .3eseses2es2uede3sw4s10ws; pick door w; open door w; .w |
| [Orc Mines](maproom/Is_Orc_Mines.png) | .4e |
| [Palace of Thalassas](maproom/Is_Palace_of_Thalassas.png) | .3eseses2es2uede3s3u |
| [Palace of Thalassas-Upper](maproom/Is_Palace_of_Thalassas-Upper.png) | .3eseses2es2uede3s3u |
| [Prison of King Cicero](maproom/Is_Prison_of_King_Cicero.png) | .3ed |
| [Rainbow Valley, The](maproom/Is_Rainbow_Valley,_The.png) | .3eseses3e2n2e4es; .3e2n2e2n2wu2eu3w2nu3enunesunwun |
| [Ravens Roost Inn](maproom/Is_Ravens_Roost_Inn.jpg) <br/> [Ravens Roost Inn](maproom/Is_Ravens_Roost_Inn.png) | From Balthazar (gatable): .esee3sw4sedssw |
| [Saurian Frontier](maproom/Is_Saurian_Frontier.png) | From Balthazar (gatable): .es2e3sw4sed2seueue3d2e2s3e2de |
| [Siren's Rock](maproom/Is_Siren's_Rock.png) | .5w3s |
| [Tabaxi Wilds](maproom/Is_Tabaxi_Wilds.png) | .3es2en; open door; .3nuw; open door n; .n; open box; .s2wnwswnw2sw2n3w |
| [Tarot, The](maproom/Is_Tarot,_The.png) | .3es2en; open door; .3nuw |
| [Tarot Manor](maproom/Is_Tarot_Manor.png) | .3es2en |
| [Tarot Maze](maproom/Is_Tarot_Maze.png) | .3es2en; open door; .3nuw; open door n;.n; open box; |
| [Tel Makor](maproom/Is_Tel_Makor.png) | .3es3e2n7e2ueu11e |
| [Temple Of Neptune](maproom/Is_Temple_Of_Neptune.jpg) | .3eseses2ee2n2e4es3en |
| [Temple of Tepeyollotl](maproom/Is_Temple_of_Tepeyollotl.png) | (No Fly, and use dark cloak, darkness, invis, water breathing and stalk while running) .3es3e2n3e3s; push column; open trapdoor up; .use; open doors east; flee e; flee e; .4n; open gates up; .unenun |
| [Thalassas](maproom/Is_Thalassas.png) | .3eseses2es2uede3sw |
| [Thalassian Savanna](maproom/Is_Thalassian_Savanna.jpg) | From Balthazar (gatable): .eseessswsss |
| [The Amaryllian Pass](maproom/Is_The_Amaryllian_Pass.jpg) | .3eseses2es2ueden |
| [The Moors of GrValdh](maproom/Is_The_Moors_of_GrValdh.jpg) | (Need Water Breathing) .3es3e2n3e; flee s; .e4se2s2ese3de3sed2ds2d; flee d; .eu; open crest; .2s2e3s4en3es; flee e; flee n; .w3nen2e |
| [Undead Midgaard](maproom/Is_Undead_Midgaard.png) | .3es3e2n7e |
| [Valley of R'Lyeh](maproom/Is_Valley_of_R'Lyeh.png) | .3es3e2n3e4s |
| [Valley of the Great Old Ones](maproom/Is_Valley_of_the_Great_Old_Ones.jpg) | From Ancient Dock: .9es3e2n3e |
| [Valley of the Mage](maproom/Is_Valley_of_the_Mage.png) | .3enenen2es2e2ses2e |

## LY Maps
| Area | Run |
| --- | --- |
| [Lyme Town](maproom/Ly_Lyme_Town.png) | **recall** <br/> gate innkeeper-seamus |
| [ Ly Poseidon's Realm,Ly Sewers of Lyme, The](maproom/_Ly_Poseidon's_Realm,Ly_Sewers_of_Lyme,_The.png) |  |
| [Castle Todesengel](maproom/Ly_Castle_Todesengel.png) | use [pink invitation](https://eq.slothmud.net/?q=castle+pink+invitation) on Lyme |
| [Ch'ung Kuo](maproom/Ly_Ch'ung_Kuo.png) | Buy a golden ticket from the Ticket girl. Board the Chan or the Nautilus and boat over / gate temple-abbot |
| [Cloud Giants and Crater Lake](maproom/Ly_Cloud_Giants_and_Crater_Lake.png) | From Barglumen (gatable) |
| [Crypt of the Yuan-Ti](maproom/Ly_Crypt_of_the_Yuan-Ti.png) | open [ornate bottle](https://eq.slothmud.net/?q=bottle+ornate) on Lyme; .6e2n4s; open crypt w; .w; open coffin; .d2s; open stone; .u3ws; open door; .2e |
| [Den of Thieves](maproom/Ly_Den_of_Thieves.png) | open [magical gateway](https://eq.slothmud.net/?q=gateway+key+magical) on Lyme |
| [Desert of Despair](maproom/Ly_Desert_of_Despair.png) | open [ornate bottle](https://eq.slothmud.net/?q=bottle+ornate) on Lyme |
| [Ebony Grove, The](maproom/Ly_Ebony_Grove,_The.png) | .enenee; push field |
| [Ebony Tower, The](maproom/Ly_Ebony_Tower,_The.png) | use [skeleton](https://eq.slothmud.net/?q=skeleton+key+ebony_tower); unlock door n; open door n; .n |
| [Irapuete](maproom/Ly_Irapuete.png) | Go to the South-East corner of the beach. All South then go all West. Buy a ticket from Pfyst and ride either the Memory or the Sounds to the island of Irapuete. |
| [Lost Cross, The](maproom/Ly_Lost_Cross,_The.png) | .s5ed4enwu; open gate; .n; open gate e; .e2ne2ne3n5w |
| [Lymean Volcano](maproom/Ly_Lymean_Volcano.png) | .s5ed4enwu; open gate; .n; close gate s; open gate e; close gate; .e2ne2n3n5wse2sw8sw; |
| [Mount 'An Mystica](maproom/Ly_Mount_'An_Mystica.png)   <br/> [Mount 'An Mystica b](maproom/Ly_Mount_'An_Mystica_b.jpg) | .enen2e; enter field; .ne2n3e |
| [Mount Olympus](maproom/Ly_Mount_Olympus.png) | .ene4n |
| [Necropolis of the Undead](maproom/Ly_Necropolis_of_the_Undead.png) | .s5ed4enwu; open gate; .n; close gate s; open gate e; .e; close gate; .e2ne2ne3n5w2sw11s |
| [Pagoda](maproom/Ly_Pagoda.png) | board the Chan or the Nautilus and boat over; .4nene4n3e4nw; kill the guards in this area and get his Chain of Palace keys; .3n; unlock door w; open door w; .2w; pick door n; open door n; .4nwn; unlock gate; open gate; .3n |
| [Poseidon's Realm](maproom/Ly_Poseidon's_Realm.png) | (Need Water Breathing) .ene3n; open manhole; .d5s |
| [Ruins Of Gildebruun](maproom/Ly_Ruins_Of_Gildebruun.png) | .s5ed4enwu; open gate n; .n;open gate e; .ene3ne3n5wse2sw6s2w; open window s; .s; open door s; .3s; open door s; .s2wn |
| [Sewers of Lyme, The](maproom/Ly_Sewers_of_Lyme,_The.png) | .ene3n; open manhole |
| [Shadowlands](maproom/Ly_Shadowlands.png) | hold [librombra](https://eq.slothmud.net/?q=librombra) at magnolia; use shadowgram |
| [Spire of Good and Evil, The](maproom/Ly_The_Spire_of_Good_and_Evil.png) | From Magnolia: .s5ed4enwu; open gate north; .n; open gate east; .e2ne2ne3n5ws; jump fence |
| [Subterranean Palace of the Undead](maproom/Ly_Subterranean_Palace_of_the_Undead.png) | .s5ed4enwu; open gate; .n; close gate s; open gate e; .e; close gate; .e2ne2ne3n5w2sw11s |
| [Temple of Blood](maproom/Ly_Temple_of_Blood.png) | .enes3enene2uses4e |
| [Temple of Poseidon](maproom/Ly_Temple_of_Poseidon.png) |  |
| [Temple of Uranus](maproom/Ly_Temple_of_Uranus.png) | .ene9n5eu8wu4eu6wu4eu3wue3n; enter archway; Kill Zeus; enter portal |
| [Temple of Yuan-Ti](maproom/Ly_Temple_of_Yuan-Ti.png) |  |
| [The Lost Castle of Kitezh and Kitezh Lake](maproom/Ly_The_Lost_Castle_of_Kitezh_and_Kitezh_Lake.png) |  |
| [Tiger Temple](maproom/Ly_Tiger_Temple.png) | .s5ed4enwu; open trunk; .s |
| [Valley of Dust and Fire](maproom/Ly_Valley_of_Dust_and_Fire.png) | .s5ed4enwu; open gate; .n |

## SE Maps
| Area | Run |
| --- | --- |
| [Se Clipper](maproom/Se_Clipper.png) |  |

## SS Maps
| Area | Run |
| --- | --- |
| [Settlestone](maproom/SS_Settlestone.png) | **recall** <br/> gate shallah-innkeeper |
| [ SS Fairy Forest](maproom/_SS_Fairy_Forest.png) |  |
| [ SS Fairy Forest Expansion](maproom/_SS_Fairy_Forest_Expansion.png) |  |
| [Arboretum](maproom/SS_Arboretum.png) | .8wus |
| [Asheron](maproom/SS_Asheron.png) | .7e2se5s3w3n; en asheron |
| [Barovia](maproom/SS_Barovia.png) |  |
| [Castle of Perseverance](maproom/SS_Castle_of_Perseverance.png) | .4n3e4n |
| [Centaurs' Domain](maproom/SS_Centaurs'_Domain.png) | .4n4w10n |
| [Citadel of Settlestone](maproom/SS_Citadel_of_Settlestone.png) | .5n |
| [City of the Undead](maproom/SS_City_of_the_Undead.png) | .7e2se5s3w4n; op hidden; .w; pick door; op door; .nwn; pick door; op door; .nn |
| [City of Theris](maproom/SS_City_of_Theris.png) | .7e2s2e |
| [Crematory](maproom/SS_Crematory.png) | .7e2se5s3w4n; op hidden; .w |
| [Crossroads](maproom/SS_Crossroads.png) | .6w2nw3nw2n; pick gateway; open gateway; .6n3e; open gate e; .e |
| [Dalina Mansion](maproom/SS_Dalina_Mansion.png) | .8wu6wn3wsw |
| [DemonWeb and Citadel, The](maproom/SS_DemonWeb_and_Citadel,_The.png) | .8wu6wn3w4s |
| [Derro Caverns](maproom/SS_Derro_Caverns.png) | .8wuw2swsws2w |
| [Dwarven Mountain, The](maproom/SS_Dwarven_Mountain,_The.png) | .8sw |
| [Ettin Village](maproom/SS_Ettin_Village.png) | .8wun |
| [Fairy Forest](maproom/SS_Fairy_Forest.png) | .6wn |
| [Fairy Rest Tree](maproom/SS_Fairy_Rest_Tree.png) | .6wn |
| [Griffons' Forest](maproom/SS_Griffons'_Forest.png) | .8se |
| [Grymlyns 01](maproom/SS_Grymlyns_01.jpg) | .6ws |
| [Infirmary of Farlorne, The](maproom/SS_Infirmary_of_Farlorne,_The.png) | .8wu6ws3w |
| [Kendermore](maproom/SS_Kendermore.png) | .8se2s6es2e; pick gate; open gate |
| [Kingdom of Salamis](maproom/SS_Kingdom_of_Salamis.png) | .8s6w3s2e; hire chopak |
| [Kozakura](maproom/SS_Kozakura.png) | .6w2nw3nw2n |
| [Labyrinth, The](maproom/SS_Labyrinth,_The.png) | .8wu6ws |
| [Lirgea](maproom/SS_Lirgea.png) | .9en5e2n2e |
| [M.A.G.I.C](maproom/SS_M.A.G.I.C.png) | .8ses3e3d3ne;touch nose; .w; (Deal with block-agg guard); .3nww; pick doors; op doors; .wnn; op doors; .w |
| [Mana Pools](maproom/SS_Mana_Pools.png) |  |
| [Mansion of the Mourned](maproom/SS_Mansion_of_the_Mourned.png) | .8wu6wn2wn |
| [Maw, The](maproom/SS_Maw,_The.png) | .7e2se3s5e |
| [Mines of Moria, The](maproom/SS_Mines_of_Moria,_The.png) | .8s16w; open door w; .w2d; open door s; .s; open barrier w; .w |
| [Ming's Temple](maproom/SS_Ming's_Temple.png) | .9en2esw |
| [Murkwood](maproom/SS_Murkwood.png) | .6w2nw2n |
| [Myconid Realms](maproom/SS_Myconid_Realms.png) | .8n2en |
| [Niebelung Beach](maproom/SS_Niebelung_Beach.png) | .7e2se4s |
| [Ogre Village and Caverns](maproom/SS_Ogre_Village_and_Caverns.png) | (Need Water Breathing) .7e2se4s6e3se2d3sue; open seaweed; .d5s; open crack; .e; open door; e; open trapdoor; .d |
| [Opera Symphonia](maproom/SS_Opera_Symphonia.png) | .4w6nw |
| [Pagoda of Enlightenment](maproom/SS_Pagoda_of_Enlightenment.png) | .7e2se3s6e |
| [Phantom Creek](maproom/SS_Phantom_Creek.png) | .9en4e4s; open doors; .4s; enter mist; .6e; open door; .e; close door; .2e2s3e2s3e3s2ws2ws; open flap; .w |
| [Ravenloft in Barovia](maproom/SS_Ravenloft_in_Barovia.png) | .9en4es |
| [Rita's Temple](maproom/OLD_SS_Rita's_Temple.png) | .9en2es3wn |
| [River of Blood](maproom/SS_River_of_Blood.png) | .7e2se5s3w4n; op hidden; .w; pick door; op door; .nwn; pick door; op door; .ne |
| [Sahaguins, The](maproom/SS_Sahaguins,_The.png) | (Need Water Breathing) .7e2se4s6e3s |
| [Shadow Keep](maproom/SS_Shadow_Keep.png) | .6w2nw5nu2nen |
| [Sin's Hold](maproom/SS_Sin's_Hold.png) | pop a charred gate key; .6w2nw5nu2nen; unlock gates n; open gates n; .3n; open door n; .n; close door s; lock door s; .eue2n; unlock doors n; open doors n; .n; close door s |
| [Sky Elves](maproom/SS_Sky_Elves.png) | .9en5e3n |
| [Temple of Fiends](maproom/SS_Temple_of_Fiends.png) | .9en4e4s; open doors south; .4s; enter mist; .6e; open door; .3e2s3e2s3e3s2ws2ws; open flap; .2w2sw2se2s4es2ese2s |
| [Temple Ruins](maproom/SS_Temple_Ruins.png) | .7e2se5s3w3n4w |
| [Tower of Nexialism](maproom/SS_Tower_of_Nexialism.png) | .9en2es2w |
| [Tower's Temple](maproom/SS_Tower's_Temple.png) |  |
| [Tysmiha's Temple of Magic](maproom/SS_Tysmiha's_Temple_of_Magic.png) | .9en5e2ne |
| [Underdark, The](maproom/SS_Underdark,_The.png) | .8ses3e |
| [Underdark 2, The](maproom/SS_Underdark_2,_The.png) | (Need Boat & Water Breathing) .8ses3e3d3nee; op rock; en; en waterfall; .w |
| [Vampire Lair](maproom/SS_Vampire_Lair.png) |  |
| [Web of Lolth](maproom/SS_Web_of_Lolth.png) | (Need Fly & Invis) .8wu6wn3w4s; pray lolth; .d; open stone; .e; cl stone; .ssddeddsded4e; flee d; .se; flee d; flee e; .n3esese2nes3e2s2eneuees; unlock gate; op gate |
| [Xanthippe](maproom/SS_Xanthippe.png) | .8wu6wn2w2s2u5s |

## VK Maps
| Area | Run |
| --- | --- |
| [Newbatia](maproom/Vk_Newbatia.png) | **recall** <br/> gate innkeeper-shelda |
| [Autumnal Forest](maproom/Vk_Autumnal_Forest.png) | .10nenw5n6w7n |
| [Blaster's Temple](maproom/Vk_Blaster's_Temple.png) | .9nw |
| [Burbalangs](maproom/Vk_Burbalangs.png) | .6n5eses |
| [Carnival](maproom/Vk_Carnival.jpg) | .10nenw6n |
| [Cavern of Star City](maproom/Vk_Cavern_of_Star_City.png) | .sws2ue; open vines; .e |
| [Chessboard](maproom/VK_Chessboard.png) | .10nenen |
| [Daar Tempest, The](maproom/Vk_Daar_Tempest,_The.png) | .3nu |
| [Farmstead](maproom/VK_Farmstead.png) | .10nenw2ne |
| [Fraternal Order of Clowns](maproom/Vk_Fraternal_Order_of_Clowns.png) | .s3w2n2w3n; buy ticket; .n2w6n; (Wait for carriage); enter carriage |
| [Mandelbrots Mansion](maproom/VK_Mandelbrots_Mansion.png) | .10nes |
| [Medieval Circus](maproom/Vk_Medieval_Circus.png) | .s3w2n2w3n |
| [Mystical Fens](maproom/Vk_Mystical_Fens.png) | .s3w2n3w |
| [Mystical Fens Wyrmling](maproom/VK_Mystical_Fens_Wyrmling.png) | .s3w2n3w |
| [Newbatia Attics](maproom/Vk_Newbatia_Attics.png) | .3n4eu |
| [Newbatia Downside](maproom/_Vk_Newbatia_Downside,_Vk_Sub-Newbatian_Mines.png) | .s3de |
| [Newbatia University](maproom/Vk_Newbatia_University.png) | .1u; enter portal |
| [Shadow Playground](maproom/Vk_Shadow_Playground.png) | .n2es; open shadow; .d |
| [Smurf Village](maproom/VK_Smurf_Village.png) | .s3w2n3w3nw; pick branches; open branches; .w |
| [Sub-Newbatian Mines](maproom/_Vk_Newbatia_Downside,_Vk_Sub-Newbatian_Mines.png) | .s2de3ne |
| [Tiger Glen](maproom/Vk_Tiger_Glen.png) | .10nenw5nw |
| [Valkyre Gang Hideout](maproom/Vk_Valkyre_Gang_Hideout.png) | .5nwn |
| [Waterfall](maproom/Vk_Waterfall.png) | .s3w2n3w3nw4ne2un2un |
