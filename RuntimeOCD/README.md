# RuntimeOCD

RuntimeOCD watches every XML patch while 7 Days to Die loads its config files. It reports where mods break each other or the game, says what the game will do about it and which mods are behind it, and fixes the clashes that have a clear fix. It needs no changes to other mods and works with any number of them. It also lists where mods' Harmony patches can undo each other's changes to the game's code, names the mod behind each warning Harmony logs when code a mod looks for is not there, and groups the exceptions in the game log, saying where each kind was thrown.

Nothing ever depends on RuntimeOCD. If a game update or another mod breaks one of its features, that feature logs a warning and turns itself off, and the game carries on as it would without it.

## What it does

### Conflict reports

Mods change the game's config XML one after another, in load order. When two mods touch the same thing, the later one wins and the game usually says nothing about it. RuntimeOCD records which mod added or changed each element. It also checks each config file once every patch is in, the way the game's loader is about to read it, and reports what the game will do with it.

Reports are written only on the machine that patches the XML: single player, or the host or dedicated server of a multiplayer game. Players who join a server receive the server's XML already patched.

The main menu's XUi files (`XUi_Menu`) are different: the game patches them once, when it starts up, before any game is loaded. RuntimeOCD checks them then and adds what it found to every report written until the game is closed. A dedicated server has no main menu, so its reports never include them. Conditional patches in those files are evaluated before a world is loaded, so the report shows what the menu actually got, which can differ from how the same condition reads in a game.

Each entry names the config file, the mod that made the change, the element concerned, the other mods involved, and the patch with its line number where there is one. For the five original kinds (Removal, Element Override, Attribute Override, Sibling Collision, Forced Parenthood), the entry says what the patch did and how each other mod is involved: which one added the element, which changed it, and which only added or changed something inside it or, for Forced Parenthood, around it. Attribute Override entries name the attribute. Not every entry is a problem: mods made to patch other mods cause many of them on purpose. The kinds of entries, from most to least severe:

| Entry | Severity | What happened |
|---|---|---|
| Derailment | critical | A patch made the game stop patching the file, so every command after it in that mod's file was skipped. |
| Load Stopper | critical | An element repeats a name that the file's loader does not allow twice, in the whole file or within one element, so the game stops loading the file there and everything after it is lost. |
| Dangling Reference | critical | An element names something that is not there when the game looks it up. Usually the game does so while it reads the element, and stops loading the file there; a few names are looked up later and break the setup of blocks and items, the loading screen or a trader's quests (see below). The entry says which, and names the mod that removed or renamed the missing name when one did. |
| Stray Element | critical | A mod added an element at the top level of a file, or directly in a `<dialog>` or `<trader_info>`, whose loader does not accept it there, so the game stops loading the file at that element. |
| Removal | high | A mod removed an element that another mod added or changed, or an element containing one. |
| Element Override | high | A mod replaced the contents of such an element (a `<set>` on the element itself). |
| Silent Replacement | high | An element repeats the name of an earlier one, and the game keeps the later one and drops the earlier, often without any message. |
| Ignored Copy | high | An element repeats the name of an earlier one, and the game keeps the earlier one and ignores the later. |
| Failed Patch | high | A Harmony patch class of a mod targets a method that is not there, so none of its patches were applied, and when the mod applies all its classes at once, neither were the classes after it (see below). |
| Shadowed Copy | medium | An element repeats the name of an earlier one, and the game keeps both but always finds the earlier one when it looks the name up (`<nav_object_class>`, `<faction>`, controls in an XUi window, `<statement>` and `<response>` in a dialog, `<preset>` in `sandbox_overrides.xml`, `<prefab_spawn_adjust>` in `rwgmixer.xml`). |
| Sibling Collision | medium | A mod added an element with the same type and `name` as one another mod added or changed, of a type RuntimeOCD has no rule for, such as in a mod's own config file. Depending on the type, the game keeps one of them, keeps both, or reports an error. |
| Attribute Override | medium | A mod changed an attribute that another mod set, changed or removed, or any attribute of an element another mod added: `<set>`, `<append>` or `<prepend>` on the attribute, `<setattribute>`, `<removeattribute>`, a `<csv>` removal, or a patch command another mod added. An element's text counts as one more attribute, which a `<set>` on the whole element also changes; changes to other attributes of the same element do not count. A repeated child whose later copy wins counts too, such as a second `<property>` with the same `name` in one element. |
| Stacked Rewrite | medium | Two or more mods rewrite the code of the same game method with Harmony transpilers or ILManipulators, so the later rewrite works on code the earlier one changed and may not find what it was written for (see below). |
| Contested Result | medium | Two or more mods' Harmony patches can change the value the same game method returns, so whenever more than one of them does, only the value from the patch that runs last is kept (see below). |
| Missing Member | medium | A mod looked up a field, property, method or nested type of the game or of another mod that does not exist, so part of the mod may be written for another version (see below). |
| Missed Target | medium | A patch matched nothing, so the game skipped it; the element it was written for may have been removed or renamed by another mod. A patch command that neither the game nor a loaded mod knows is reported here too. |
| Forced Parenthood | low | A mod added elements inside one that another mod added or changed, or inside an element further down from it. Often intended; listed so you can check. |
| Text Override | low | A mod's `Localization.csv` replaces text that another mod's file wrote for the same key and language. Replacing the base game's text is not reported. |
| Double Entry | low | A mod listed something again that another mod already has in the same list (a loot or trader `<item>`, an `<entity>` or `<e>` in an entity group, a recipe `<ingredient>`, a `<quest>` in a quest list, a `<response_entry>` in a dialog statement, a `<weather>` or `<decoration>` in a biome, an `<AudioClip>` in a sound, a `<township>` in `rwgmixer.xml`, a loading screen `<tip>`, a `<window>` in a window group), and the game keeps both, so it counts twice. |
| Bypassed Rewrite | low | A mod's Harmony prefix can skip a game method whose code another mod rewrote, and when it does, that rewrite does not run either (see below). |
| List Merge | info | RuntimeOCD merged list entries instead of letting one mod overwrite another (see below). |
| Extra Recipe | info | A mod added another recipe for something another mod already has a recipe for; the game keeps both. |
| Shared Method | info | More than one mod patches the same game method with Harmony. Listed only with `HarmonyConflicts` set to `All`. |
| Missing Type | info | A mod looked up a type that neither the game nor any loaded mod has, usually to check for an optional mod that is not installed (see below). |
| Skipped Patch | info | A Harmony patch of a mod that the mod marked as optional targets a method that is not there, so Harmony left that patch out and went on with the rest of its class (see below). |

Entries are written to be scanned:

- Mod names are in brackets, such as `[MyMod]`, so searching for `[MyMod]` finds that mod and no other whose name contains it. This is the mod's real name (`Name` in its `ModInfo.xml`). The first time an entry names a mod, its display name follows in parentheses, such as `[MyMod] (My Great Mod)`, unless the two differ only in spaces, punctuation or capitals. The game log and the console show it the same way. In a Markdown preview each name links to the mod's own report. Every link in a report is written this way, with its target defined at the end of the file, so the text stays readable in a plain text editor: a kind reads `[Removal][kind-removal]` instead of a path.
- Entries that read the same except for the element they concern are one entry, which names the first five elements and counts the rest. One broad patch that changes 200 items is one entry, not 200.
- Every entry ends with a short id such as `(ocd-3f2a1c)`, so it can be named in a message. The id stays the same while the conflict does, even when the patch moves to another line of its file.
- An entry the last report did not have starts with **New**. An entry that only partly changed says how many of its elements are new, such as **3 new**.
- A patch inside a conditional that checks for the other mods involved, with `mod_loaded` or `mod_version`, was written for them. Its entry says so and is listed last in its file, under **Expected interactions**, and the summary counts these apart. A critical entry is never listed there, since the file still fails to load.

What the game does with repeated names and missing references was read from its loaders, file by file:

| File | Checked |
|---|---|
| `loot.xml` | Repeated container and group names stop the load (container names ignore case). A template named like an earlier loot group stops it; a repeated template replaces the earlier one. A loot entry's `group` must be defined earlier in the file, and a group cannot name itself. A loot entry's item must be an item, item modifier or block. |
| `progression.xml` | Every attribute, skill, perk, book, book group and crafting skill shares one table of names, ignoring case; a repeated name stops the load. |
| `entityclasses.xml`, `vehicles.xml` | A repeated name stops the load (vehicle names ignore case). In `entityclasses.xml`, so does a repeated color; an entity class's `extends` must name a class defined earlier; and a second `<replace_properties>` or `<replace_passive_effect>` clears what the first one held, for everything read after it. |
| `quests.xml`, `challenges.xml` | Repeated quest and quest list ids, and repeated challenge, group and category names, stop the load (ignoring case). An element the file does not accept at its top level stops it too. A challenge must have a `group` that is defined earlier in the file, and a quest item's `item_template` must be an item, item modifier or block. A challenge group that has challenges or a `hidden_by` needs a `category` the file defines; without one the file loads, but players who spawn stay on the loading screen. |
| `twitch.xml`, `twitch_events.xml` | An element the file does not accept at its top level stops the load. A repeated `twitch.xml` action is ignored; so is a repeated `random_group`; a repeated `vote_entry` or `vote_type` name stops the load. |
| `items.xml`, `blocks.xml`, `buffs.xml`, `entitygroups.xml`, `item_modifiers.xml` | A repeated name replaces the earlier element: silently for items, buffs and entity groups (the whole group), with an error in the log for blocks. An item modifier named like an item replaces the item. A second `item_property_overrides` for the same item in one modifier replaces the first. A block's or item's own `Material` must exist. What a block, item or item modifier `Extends` must be defined earlier: a block for a block, an item or block for an item, and any of the three for a modifier. An entity in an entity group must be an entity class or `none`, whether the group lists it as an element or as a line of text. |
| `blocks.xml` (after loading) | The blocks named in `UpgradeBlock.ToBlock`, `DowngradeBlock`, `SiblingBlock`, `MirrorSibling`, `PlantGrowing.Next` and, with `IsGrowOnTopEnabled`, `PlantGrowing.GrowOnTop` must exist. The game looks them up only after it has read `item_modifiers.xml`; a missing one ends the setup of every block after it and of every item, and the game's error names `item_modifiers.xml`. |
| `materials.xml`, `painting.xml`, `gameevents.xml` | A repeated material or paint `id` replaces the earlier one. The first of two action sequences with the same name is kept. An element `gameevents.xml` does not accept at its top level stops the load. |
| `recipes.xml` | A recipe's name and each ingredient must be an item, item modifier or block. |
| `spawning.xml` | A spawn's `entitygroup` must exist, and a repeated spawn `id` in one biome stops the load. A repeated `biome` or `entityspawner` name replaces the earlier one. |
| `traders.xml`, `gamestages.xml`, `shapes.xml` | A repeated trader `id`, trader item group or trader stage template name, a repeated game stage spawner or group name (a group's name without its `S_` prefix, underscores or a digit in front), or a repeated shape or shape category name (ignoring case) stops the load. So does an element `traders.xml` does not accept at its top level or in a `trader_info`. A trader entry's `group` must be defined earlier in the file, and its item must be an item, quest item, item modifier or block. A game stage spawn's `group` must be an entity group, and a game stage group's `spawner` must exist. |
| `events.xml`, `utilityai.xml`, `ui_display.xml` | The first of two events with the same name is kept, with an error in the log (ignoring case); the first AI package and the first trader category with a name are kept silently. A repeated `item_display_info` or `crafting_category_list` `display_type` stops the load, and an item display's `extends` must be defined earlier. |
| `nav_objects.xml`, `npc.xml`, XUi `windows.xml` | A repeated nav object class, faction, or control anywhere in one window is kept, but name lookups find the first (a later faction's relationships are applied to the earlier one). A repeated relationship in one faction keeps the later value; the faction it names must exist. A repeated `npc_info` `id` stops the load. A nav object class's `extends` must be defined earlier. The first of two top-level windows with the same name is kept. |
| `physicsbodies.xml` | A repeated body name stops the load, and the loader also drops every body it had already read. |
| `blockplaceholders.xml` | Placeholder targets are all kept, so a repeat counts twice; a repeated placeholder adds its targets to the earlier one's. |
| `dialogs.xml` | A repeated dialog id stops the load, and so does an element a dialog does not accept. Statements and responses with the same id in one dialog are both kept, but the dialog only reaches the first; a `<response_entry>` listed twice in a statement is offered twice, unless both carry the same `uniqueid`. |
| `quests.xml` (below the top level) | A `<quest>` in a `<quest_list>` must be defined earlier in the file; if it is not, the file loads, but the game throws an exception when a trader that uses the list first builds its quests. A `<quest>` listed twice in a `<quest_list>` counts twice (ignoring case); a repeated `<variable>` in one quest keeps the first; a repeated `<quest_item>` `id` takes the earlier item's slot; `<quest_tier_reward>` elements with the same `tier` both give their rewards. |
| `biomes.xml` | A repeated biome name (ignoring case), biome map color or POI map color stops the load. A biome's name must have a `biomemap`, and the blocks that layers, resources, decorations and POIs name must exist; a repeated biome map name keeps the first silently. Weather groups, decorations and layer resources are lists, so a repeat is rolled again; a repeated replacement source keeps the later target. |
| `sounds.xml`, `subtitles.xml` | A repeated sound (ignoring case), subtitle or speaker color stops the load. A sound's audio clips are a list, so a repeated clip is picked more often. |
| `rwgmixer.xml` | A repeated world, street tile or district (ignoring case) replaces the earlier one; a later street tile without counts or density, or a later world without `world_size`, keeps the earlier one's values for them. A repeated township is a second township type. Prefab spawn adjustments are tried in order, so a later one with the same `partial_name` only applies by tags. Properties keep the later value. |
| `misc.xml` | A repeated trigger effect keeps the first, with an error in the log, but only within one controller type: an effect with `type_ds` is a Dualsense effect, one with only `type_xb` an Xbox effect, and one of each may share a name. A repeated hold id replaces the earlier hold. |
| `archetypes.xml`, `qualityinfo.xml`, `videos.xml`, `signs.xml` | A repeated archetype (ignoring case) or quality key replaces the earlier one; the first video with a name is kept silently; the first sign with a guid is kept, with an error in the log. |
| XUi `templates.xml`, `styles.xml`, `xui.xml` | Templates are known by their element name: a repeat replaces the earlier one, and one in `XUi_InGame` or `XUi_Menu` replaces an `XUi_Common` template with the same name. A repeated style entry keeps the later value; two styles with the same name and type are merged. A repeated window group (ignoring case) is skipped; a window listed twice in a group is built and shown twice. |
| `sandbox_overrides.xml`, `toolbelt.xml` | An element `sandbox_overrides.xml` does not accept at its top level stops the load. A repeated preset is listed twice, but found by name (ignoring case) only as the first. Only the first `editorconfig`, and its first `slots`, is read. |
| `dmscontent.xml`, `loadingscreen.xml` | Two music sections or contents with the same name that both set `source`, or two sections that both set `samples`, stop the load. Loading screen tips and backgrounds are lists, so a repeat is shown more often. |
| Lists | Loot and trader entries (by `name` or `group`), entities in an entity group and recipe ingredients are all kept, so a repeat counts twice (a repeated ingredient adds up with its earlier row, or becomes a second row when it directly follows it). A second recipe with the same name is a second recipe. |
| Properties | In the files whose loaders read every `<property>` through the same code (items, blocks, item modifiers, entity classes, materials, vehicles, nav objects, challenges, quests, game events, `twitch.xml`, `spawning.xml`, `worldglobal.xml`, `weathersurvival.xml`, `painting.xml`): a repeated property name in one element keeps the later value, and `param1`, `param2` and `data` from an earlier copy when the later one has none. A `<property>` named like an earlier `<property class>` of the same element stops the load. In `entityclasses.xml`, a repeated `<property>` in `<replace_properties>` or `<replace_passive_effect>` stops the load. |
| Effect groups | A repeated `<display_value>` name in one `<effect_group>` stops the load (ignoring case). Repeated `<effect_group>`, `<passive_effect>`, `<triggered_effect>` and `<requirement>` elements are all kept, so they are not reported. |
| `Localization.csv` | Text a later mod replaces for an earlier one. |

Some config files hold `<conditional>` blocks that stay in the file after patching. The game resolves most of them on the host before it reads the file, and RuntimeOCD checks the result. A conditional with `evaluator="client"` is resolved on each player's machine instead, so RuntimeOCD checks the contents of every branch: a name defined in one counts as there, an entry for something inside one says that it applies only while the branch's condition holds, and two branches of one conditional are never compared, since only one of them is used.

Problems that involve only the base game are not reported.

Two files have a further step that the game runs only when the file has loaded to its end, so a stop there costs more, and the entry says so: after `item_modifiers.xml` the game gives every item its id and finishes the setup of all blocks and items, and after `materials.xml` it loads the block textures.

The game reads nothing in a file past the element where its load stops. The check still looks further, so every problem in the file can be fixed in one pass: entries past the stop say that the game does not get that far yet and apply once the stop is fixed. Names a file defines from its stop on are not loaded (an element counts only once the game has read all of it), so a later file that looks one up fails too. A stop in `blocks.xml` loses every block for loot, since the game makes items from blocks only once that file is fully read. Either way, the entry for the lookup names that file and the mod behind its stop, at most once per file rather than once per lookup.

### Harmony patches

Mods that ship code change the game's methods with Harmony patches. Harmony runs every mod's patches on a method, but two kinds of overlap can quietly undo a mod's changes. A transpiler or ILManipulator rewrites a method's code, and a second mod's rewrite works on code the first one already changed, which may no longer be the code it was written for. A prefix that skips a method also skips every change that other mods' transpilers made to its code.

A third kind of overlap is about the value a method returns. Patches that take `ref __result` or `ref __resultRef`, or postfixes that return the result, can each change it, and the game gets the value from the one that runs last: HarmonyX runs the prefixes, then the method, then the postfixes that return nothing, the postfixes that return the result and finally the finalizers.

The report lists all three under a `Harmony patches` heading: a Stacked Rewrite names the mod whose rewrite is applied last, a Contested Result the mod whose patch changes the result last, and a Bypassed Rewrite the mod whose prefix can skip the method. None of them means the mods break: a rewrite may still find what it looks for, most prefixes skip only in some cases, and patches often change the result only in cases the others leave alone. With `HarmonyConflicts` set to `All`, the report also lists every other game method that more than one mod patches, as Shared Method entries. A mod's patches are never compared with its own, and the game's own Harmony patches are left out.

The report is written as soon as the game has loaded its config files, before it creates the world, so a game that then fails to finish starting, for example when the player spawns, still leaves one. It lists the Harmony patches as they are at that point, and is written again once the game has started if mods added patches in between that change it. Some mods add patches later still, for example when the player spawns. `ocd patches` lists the overlaps as they are at that moment, on any machine, including a player who joined a server; `ocd patches all` adds the shared methods. Changes to the game's code made without Harmony, such as MonoMod hooks, are not seen.

### Two versions of Harmony

Mods with code use Harmony to change the game, and the game brings one version of it for all of them. When another version is loaded too, the two can get mixed up: a part of one version ends up with a part of the other, which can break mods and parts of the game in all sorts of ways, with errors that do not point to the real cause. The other version usually comes from BepInEx, another mod loader that some overhauls install and leave behind, or from a mod that ships its own `0Harmony.dll`.

RuntimeOCD checks for this when the game starts. If the mix-up does harm, a line in the log starting with `Two versions of Harmony are mixed up` names where the other version came from and what to do about it. The conflict report opens with the same text, and `ocd status` shows it. A second copy that harms nothing is not mentioned.

### Code lookups that find nothing

Mods often look up parts of the game's or other mods' code by name, through Harmony's `AccessTools`. When the name is not found, Harmony logs a warning such as `AccessTools.Field: Could not find field for type World and name EntityId`, without saying which mod asked. RuntimeOCD finds the mod whose code made the lookup and writes a line right after each new warning in the game log naming it, the method that asked and what the warning most likely means:

- a type that neither the game nor any loaded mod has is a Missing Type, usually a check for an optional mod that is not installed;
- a member or nested type that its type does not have is a Missing Member, which says whether the type belongs to the game or to which mod, and lists members whose names differ only in case and members of another kind with the same name, such as a field where a property was asked for. A method named `get_X` or `set_X` is reported as the getter or setter of the property `X`, and a lookup Harmony made to find a patch's target says so.

When the target of a patch is not there, Harmony does not apply that patch class and throws an exception, and `Harmony.PatchAll` with an assembly stops there, so the mod's classes after it are not applied either; thrown from `InitMod`, it also ends the rest of the mod's start-up code. RuntimeOCD reads that exception from the game log and adds a Failed Patch entry, which names the patch method, the mod's method that applied it and what did not happen. A patch the mod marked as optional (`[HarmonyOptional]`) is left out instead, with the warning `Skipping optional patch ... - target method not found`; RuntimeOCD names the mod after that warning and lists it as a Skipped Patch.

These entries are in the report under `Code lookups`, each counted once with how often it happened. Lookups made later, for example when the player spawns, are in the game log and in `ocd lookups`. RuntimeOCD starts watching when the game initializes its code, in load order, so lookups that mods loading before it make while they initialize are not explained.

TFP_Harmony, which the game ships, also warns whenever a type of the game without the `Preserve` attribute is looked up by name: `Type:... is missing the UnityEngine.Scripting.Preserve attribute, this will fail on consoles`. It is a check for console builds and harmless on PC and dedicated servers. RuntimeOCD writes a line after the first such warning for each type, saying so and naming the mod whose code looked the type up, or that the game did, which usually means a config file names the class.

### Exceptions in the game log

A broken mod can throw the same exception many times a second, which buries the rest of the log under identical stack traces that do not say which mod is involved. RuntimeOCD groups the exceptions the game logs by their type and the top of their stack trace, and writes one line in the game log the first time each kind happens, saying where it was thrown:

- in a mod's code, naming the mod, and the game method it patches when that code is a Harmony patch;
- in code that is not a mod's, called from a mod's code further down, naming that mod; when another exception wraps it, as Harmony does when a patch fails, the wrapper's frames are searched for that mod too;
- inside a game method that mods patch with Harmony, naming those mods and which of them rewrite the method's code, since a rewrite runs inside the method's own frame while prefixes and postfixes show up as frames of their own;
- with no mod code on the stack.

When the first exception of a kind came from a part of an entity, such as its model, the line also names the entity's class, for example `npcTraderJen`. That often points to the mod that changed the entity, even when none of that mod's code is on the stack. Exceptions thrown while the game updates all entities in one go do not say which entity it was.

Later exceptions of the same kind are only counted. When a game ends, the log lists every group with how often it happened, followed by the address of [LogOCD](https://7bytestodie.github.io/mods/logocd/), a web page that opens the log in your browser and shows what broke first and which mods were involved. It uploads nothing. `ocd exceptions` shows the same list of groups at any time. After 100 groups, further kinds are only counted together.

Where an exception was thrown is not always where the problem is: a mod can leave the game's data in a state that makes the game's own code fail later, with no mod code on the stack. So the lines name the mods involved and do not blame any of them. RuntimeOCD catches nothing, so every exception behaves as it would without RuntimeOCD. Exceptions logged while mods that load before it initialize are not grouped.

### Repeated errors in the game log

RuntimeOCD keeps one repeating error from filling the game log, so the log stays small enough to share and read. The game writes every error in full each time it happens, and a broken window or zombie can cause one on every frame: in one player's log, a single error took up 20 of its 21 MB.

With `LimitRepeatedErrors` on, the first 10 identical copies of an exception, error or warning are written as usual. After that they are only counted, and about once a minute a line says how often it came back:

    Exception group 2 keeps repeating. From here on its repeats are counted, not written to this log, with a line about every minute while it goes on.
    Exception group 2 repeated 1940 times in the last 60 seconds (1950 in total).

Exceptions of one group whose text changes each time, for example because it names a different entity, are written 50 times before they are counted. The F1 console still shows every error, and the counts in `ocd exceptions` stay complete. If the game crashes, only the count since the last such line is lost.

Ordinary log lines are never left out. Errors logged before the game has loaded its mods, and lines that a mod or the engine writes without the game's or Unity's log functions, are not limited. Turn the setting off when you need every copy with its exact time, for example while you work on a mod.

### Which mods cause short freezes

The game keeps making small objects that it soon stops needing, and pauses now and then to clean this garbage up. Mods that make a lot of it cause more pauses, which feel like a short freeze every few seconds. `ocd garbage` records which code makes the garbage and lists the mods with the most first:

1. Load a world and go where the game stutters.
2. Open the console (F1), enter `ocd garbage`, and close the console within 5 seconds.
3. Play as usual for 30 seconds. `ocd garbage 60` records for 60 seconds, and the longest recording is 120 seconds.
4. Open the console again for the result. `garbage_report.md`, in the reports folder, adds the methods, the kinds of objects and the code that called them.

Garbage counts for the nearest mod that asked for it, even when the game's own code makes it. Garbage that a mod causes in other ways, such as by adding more zombies, counts for the game. The amounts are estimates.

Nothing of this runs until you enter the command. While it records, the game runs slower. It is also the one part of RuntimeOCD that could crash the game, because it works at a level where an error cannot be caught, so use it in a world you can afford to lose progress in. It has only been tried on Windows; where the game does not allow it, the log says so and nothing else happens. On a server, only admins can use `ocd` unless its permission level is changed.

### Real problems stay loud

When a mod makes the game stop loading a config file, the game shows its own error, and RuntimeOCD does not hide it: the file fails as it would without RuntimeOCD, so players notice and mod authors find their mistakes. What RuntimeOCD adds is the cause. Every critical finding is written to the game log as a warning on every load, next to the game's error, naming the element, the mods involved and what is lost, so the explanation travels with any log a player shares. It is in the report too.

The one exception is a copy that changes nothing. When a repeated name would stop the load and the later copy is identical to an earlier one (two mods adding the same challenge category, or a mod installed twice), removing it changes nothing in the game, so with `RemoveIdenticalCopies` on RuntimeOCD removes it before the game parses the file and before it sends the XML to players who join. The log and the report list each removal. Copies that differ in any way are left for the game to fail on.

Some mods, such as Better Mod Compatibility, turn errors that would stop a config file loading into warnings. RuntimeOCD still reports the conflicts as they would play out without such a mod: they are real, and the authors of the mods involved can fix them. When Better Mod Compatibility is installed, every report file opens with a line saying so, since some severities may then be overstated.

### Merged buff lists

`BuffsWhenWalkedOn` on blocks and the explosion `Buff` list are lists that several mods often add to. The game reads only the last copy of such a property, so a mod that replaces the list, or adds a second copy of it, silently drops the entries other mods added.

With merging on, a replacement keeps the entries that other mods added, and a second copy of the property is merged into the first. A mod can still remove the base game's entries and its own earlier ones. A patch that adds entries with `csv op="add"` already adds instead of replacing and is left as it is. A merge that fails partway is undone, and the game applies the patch as usual.

### Shared screen effects and sound filters

Many buffs and items use the same screen effects and the same stunned and deafened sound filters. The game keeps one value per effect, so the last source to set it decides for everyone: one buff ending turns the effect off while another buff still wants it.

RuntimeOCD keeps track of every source. The strongest one is shown, and an effect stops only when no source still holds it. A source that turns off an effect it never turned on, such as an item that cures a lasting effect, still clears it for everyone. `ocd fx clear` and `ocd mixer clear` turn everything off if a mod ever leaves an effect on.

### Game issues mods run into

- **Timers at or below zero.** The timer window used for looting and lockpicking never counts down a time at or below zero, so the window stays open until it is cancelled. Mods that shorten those times can reach zero when their bonuses stack with the game's own. With `FixNegativeTimers` on, such a timer finishes at once.
- **AddBuff with several buffs or targets.** When an `AddBuff` action without a duration adds a buff to the local player that it already added within the last minute, the game returns from the whole action, so every later buff name and target in it is skipped. The check only exists to avoid logging the same analytics event twice. With `FixAddBuffEarlyReturn` on, the action skips that logging and carries on.
- **Collision that does not match a resized entity.** When an entity is resized, the game sets its model to the new size, but multiplies its collision (the capsule it moves with and the body players and other entities bump into) by the new size on top of the size it already has. Every entity whose class has a `SizeScale` is resized once when it is created, which is right on its own. Any later resize compounds: the twitch and sandbox size buffs, mods that give entities random sizes, and, on players who join a server, the size the server sends for an entity that was resized. So a resized zombie collides as if it were bigger or smaller than it looks. With `FixSetScaleColliders` on, every resize gives the collision the size the model gets, by the game's own rules for one resize: the capsule never gets narrower than the entity's unscaled one, and a height just above 1.89 blocks snaps down to 1.89. A crawler's lower height follows its size too. If another mod also patches how entities are resized, this steps aside and the game log names that mod.
- **Stutter from many buffs.** Whenever the game or a mod looks up a stat of a player, zombie or NPC, the game copies a list of tags once for every buff on that entity, even when nothing in the list changes. The more buffs, tags and stat lookups the mods in a pack add, the more memory these copies fill, and the game pauses to clean it up. With `FixBuffTagCopies` on, the list is copied only when a tag is added to it. Buffs work the same.

## Settings

Settings are read from `settings.json` in the `RuntimeOCD` folder inside the game's user data folder (`%APPDATA%\7DaysToDie\RuntimeOCD` on Windows); `ocd status` prints the file's full path. The file is created with the defaults on first start. Changes apply the next time the game starts.

| Setting | Values | Default |
|---|---|---|
| `ConflictReports` | `Off`, `WhenModsChange`, `EveryGame` | `WhenModsChange` |
| `HarmonyConflicts` | `Off`, `Risky`, `All` | `All` |
| `RemoveIdenticalCopies` | `true`, `false` | `true` |
| `MergeBuffsWhenWalkedOn` | `true`, `false` | `true` |
| `MergeExplosionBuffs` | `true`, `false` | `true` |
| `ScreenEffectsCompatibility` | `true`, `false` | `true` |
| `AudioMixerCompatibility` | `true`, `false` | `true` |
| `FixNegativeTimers` | `true`, `false` | `true` |
| `FixAddBuffEarlyReturn` | `true`, `false` | `true` |
| `FixSetScaleColliders` | `true`, `false` | `true` |
| `FixBuffTagCopies` | `true`, `false` | `true` |
| `LimitRepeatedErrors` | `true`, `false` | `true` |

`WhenModsChange` makes a new report only when the load order, a mod's version, any mod's config XML, `Localization.csv` or DLLs, the mods that did not load, the game's version, the Gears settings, `HarmonyConflicts` or `acknowledged.txt` changed since the last report. `HarmonyConflicts` decides which Harmony overlaps the report lists: `Risky` lists Stacked Rewrite, Contested Result and Bypassed Rewrite entries, `All` adds Shared Method entries, and `Off` lists none. Explanations of failed code lookups need no setting. A setting with an invalid value keeps its default, and the game log names the setting.

RuntimeOCD remembers the last report in `last-report.txt`, next to `settings.json`, to tell whether the mods changed and to compare each report with the one before. Deleting it makes the next game write a fresh report, which then has nothing to compare with.

## Reports

Reports are Markdown files in a `RuntimeOCD_reports` folder next to the game's own log files (`%APPDATA%\7DaysToDie\logs\RuntimeOCD_reports` on Windows), the folder the game's "open logs" button opens and the one players send when asked for their logs. On a dedicated server that is the folder its `-logfile` option names. When the game writes no log file, or its log is not a file in a folder RuntimeOCD can write to (such as a server started with `-logfile /dev/stdout` to log to its console), they go to a `reports` folder next to `settings.json` instead; `ocd status` prints the folder in use.

- `summary.md`: the game version, what changed in the mod list since the last report, the mods the game found but did not load, and for each kind the number of entries, how many are new and how many were resolved since the last report, with a line on what the kind means and links to the files below. Harmony patches have a table of their own above the one for config files, unless `HarmonyConflicts` is `Off`, and failed code lookups one below it. Then every critical entry in full (up to 20), and a table of each mod's entries by severity.
- `changes.md`: the entries that are new since the last report and those that were resolved, by kind and config file. "The last report" is the last one for a different mod list, game version or settings, so a report written again for the same setup keeps showing the changes since the setup last changed.
- `full_report.md`: the summary, the changes and every entry, in one file to share as a single attachment.
- `full_report.html`: the same as a web page, for anyone without a Markdown viewer. It is self-contained and loads nothing, so any browser opens it from disk.
- `report.json`: every entry for other tools, with its id, kind, severity, config file, mods, targets and text, how many of its conflicts are new, whether it is an expected interaction or acknowledged, and whether it is a copy RuntimeOCD removed as identical; also the game version, the mods in load order and the mods that did not load. Each loaded mod has its display name, its version, whether it was added or updated since the last report, its folder, whether it has code, and the mods whose code its own code was built against.
- `by kind/`: one file per kind of entry that has any, named so that sorting by name puts the most severe first (`1 Critical - Load Stopper.md`, `2 High - Removal.md`, ...). Each lists its entries by config file and names the mod behind each one.
- `by mod/`: one file per mod involved. It starts with the other mods that acted on that mod's work (see below), then lists every entry the mod is part of, by config file.
- `garbage_report.md`: the result of the last `ocd garbage` recording, if there was one.

The subfolders and the files are replaced each time a new report is written, except `garbage_report.md`, which the next recording replaces.

### Which mods acted on a mod's work

When a mod stops working as it should, the first question is usually which other mod is behind it. Each mod's file in `by mod/` starts with the other mods whose patches or code acted on its work, most severe first, each with its entries by kind and id. `ocd suspects <mod>` shows them in the console, one line per mod with its severity counts and kinds, such as `[ModY]: 1 high, 2 medium (Removal, Attribute Override)`, and ends with the path of the mod's report. A mod counts as having acted on another's work when it:

- removed, replaced, changed or added inside an element the other mod added or changed, repeated a name it uses, or replaced its text (the five original kinds, Sibling Collision, Text Override, Double Entry, Extra Recipe, Silent Replacement and Load Stopper);
- had its copy of a repeated name win over the other mod's later copy (Ignored Copy, Shadowed Copy), removed a name the other mod refers to, or stopped the file that defines it (Dangling Reference);
- rewrote, could skip, or runs after the other mod's Harmony patch on the same game method (Stacked Rewrite, Bypassed Rewrite, Contested Result), or no longer has code the other mod looks for in it (Missing Member).

This names the mods involved, not who is at fault: a mod made to patch another is often meant to do exactly this. Expected interactions, acknowledged entries and copies RuntimeOCD removed as identical are left out. In the console, the config file entries come from the last `report.json`, so they are there in a game that wrote no new report, and only on the machine that writes reports; Harmony patches and code lookups are read as they are now on any machine. The console also counts the problems of the mod's own patches or code that name no other mod, such as a Missed Target, and this game's exception groups that involve the mod.

### Acknowledged entries

Once you have reviewed an entry and found it fine, you can stop seeing it: add its id, such as `ocd-3f2a1c`, on a line of its own to `acknowledged.txt` in RuntimeOCD's data folder, next to `settings.json` (`ocd status` prints the path). Later reports still count acknowledged entries, in the summary's tables and in a short section of their own, but no longer list them. Text after a `#` is a comment, so a line can say why, and anything after the id on its line is ignored. An id that a later report makes longer, to tell it apart from a new entry, still matches, and so does an id with or without the number that tells repeated entries apart. The summary names the ids in the file that no longer match any entry, so they can be removed. Changing the file makes a new report with `WhenModsChange`. `full_report.md` explains the file at the top, so an AI assistant helping you read a report can offer to write it.

## Console command

Lists in the console show at most 15 lines, then how many more there are and where to find them: the reports have every entry, and the game log explains every exception group.

- `ocd status`: settings in use, where the settings, reports and acknowledged entries are, the warning about two versions of Harmony if there is one, features that could not be turned on or stopped after an error, and the game methods RuntimeOCD patches
- `ocd report`: a digest of the last report (entries by severity and kind, and the mods with the most severe entries), where the reports are, and the paths of `full_report.html` and `summary.md`
- `ocd patches` / `ocd patches all`: Stacked Rewrite, Contested Result and Bypassed Rewrite entries as they are now / also Shared Method entries, one line per method with the mods involved
- `ocd lookups`: code lookups that found nothing, and patches that failed or were skipped, since the game started, with the mod that asked
- `ocd exceptions`: exceptions since the game started, one line per group with how often it happened and the mods involved; the log explains each group
- `ocd suspects <mod>`: one line per mod whose patches or code acted on that mod's work, most severe first, and counts of its own problems and of the exception groups that involve it
- `ocd garbage` / `ocd garbage <seconds>`: records which mods make the garbage that the game pauses to clean up, for 30 seconds / for up to 120 seconds; the game runs slower meanwhile and could crash
- `ocd fx` / `ocd fx clear`: screen effects and the sources holding them / turn them all off
- `ocd mixer` / `ocd mixer clear`: sound filters and the sources holding them / turn them both off
- `ocd debug on` / `ocd debug off`: log merged patches and every screen effect and sound filter decision
