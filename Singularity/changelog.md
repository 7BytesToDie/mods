# Singularity 8.0.0

- 7DTD 3.5 compatibility: Rebuilt for 7DTD 3.5. This version does not run on 3.4.
- 7DTD 3.5 compatibility: Fixed explosions throwing errors on 3.5 when Nonlethal Explosives is enabled (XFX enables it).


# Singularity 7.0.1

- Fixed: An sgop operation using modsetting() could fail to load when no game was running, such as when creating a world in the world editor. sgop now gets the setting from Gears the same way a cond does, so both always get the same value (see blocks.xml).
- Changed: An sgop that uses modsetting() now requires Gears. Put such patches inside mod_loaded('Gears'), or loading stops with an error naming Gears (see blocks.xml).


# Singularity 7.0.0

- New feature: SG_IsFacing requirement, which passes when an entity is looking toward the other entity of the event (attributes target and cone, see blocks.xml).
- New feature: Stock deafness effect SG_buffDeafness that any mod can apply, with its own icon and text in 13 languages (see blocks.xml).
- New feature: SetCVarFromGearsSetting action, which stores a player's own Gears Global setting in a local cvar that XML can check (see blocks.xml).
- New feature: DisableCustomDrowningEffectsCVar and DisableCustomBurningEffectsCVar properties, which switch the custom drowning and burning screen effects off for a single player (see blocks.xml).
- New feature: FlashColor enum in Singularity.Core, for Gears selectors.
- Changed: Renamed the SG_XFXIsNonlethalExplosive property to SG_NonlethalExplosive. The old name is no longer read.
- Changed: Renamed the stock sounds bbxfx_ringingEars, bbxfx_loudBang and bbxfx_fastHeartbeat to SG_RingingEars, SG_LoudBang and SG_FastHeartbeat. The old names no longer exist.
- Improved: The non-lethal explosive examples in blocks.xml now use the Explosion properties the game actually reads (Buff, RadiusEntities), and the documentation now says that blocks between the blast and an entity shield it.
- Improved: Release builds now include debug symbols, so Singularity errors in the log show line numbers.
- Fixed: The color attribute of SG_VFXOverlay screen effects was ignored, so every overlay showed as white.


# Singularity 6.0.0

- New feature: Stalking. Entity classes with `SG_AIStalkChance` above 0 roll to stalk players. A stalking entity approaches cautiously beyond `SG_AIStalkMinDistance` (default 15), freezes while an aware player is looking at it, and runs a countdown. When the countdown expires, `EAIStalkPlayerSG` either commits to the approach or backs off, depending on confidence.
- New feature: Speed animation sync. Entity classes that set `SG_SpeedAnimSync` to true move at their MoveSpeed values in blocks per second by adjusting how fast their animations play. Other classes keep vanilla playback.
- New feature: Corpse investigation (`EAIInvestigateCorpseSG`). Entities approach nearby corpses, may be startled into fleeing, and investigate each corpse at most once per 120 seconds.
- New feature: `RollEntityScale` gains `variance` (overrides min and max), `healthMode` (Vanilla, BySize or Both) and `scaleHarvest` (0-100).
- New feature: `EAISetTargetSG` gains `excludeFlags`, which skips living candidates carrying any listed entity flag, and `corpseRadius`.
- New feature: `SG_AIChaseWhileVisible` keeps a chase going while the target stays visible. `SG_AIPlayerLevelThreatMultiplier` scales the player level's contribution to threat.
- New feature: `<sgop>` standalone patch element, with the operations `scalePercent`, `floor`, `ceil`, `appendText` and `prependText`, and `segment` and `group` for regex-targeted changes.
- New feature: Console commands `sgroll`, `sgstalk` and `sgmove` for inspecting roll state, stalking and movement.
- New feature: Added a loading screen tip.
- Removed: The `singularity_op` attribute on `<set>` and `<setattribute>`. Use `<sgop>` instead. The element's placeholder value is now applied.
- Changed: `SG_AIConfidenceScale` is renamed `SG_AIConfidenceFactor`. The old name is no longer read.
- Removed: `fleeCorpses` in `EAIRunawayFromEntitySG`. Include the `Corpse` token in `flags` instead.
- Changed: Corpse eating in `EAISetTargetSG` is now opt-in. Previously a hungry entity with no corpse settings ate any corpse except its own class. Corpse scanning now requires `corpseClass`, `corpseFlags`, `corpseRadius` or `cannibalismChance`. With `cannibalismChance` alone, an entity eats only its own class, and only when the roll succeeds.
- Improved: Malformed numeric config values now raise an error naming the property, instead of silently falling back to a default.
- Improved: `EAIRunawayWhenHurtSG` fires on damage taken while no other combat task is running, such as a hit from an unseen source while wandering. The default `healthPer` stays at 1.0.
- Improved: `EAIRunawayFromEntitySG` no longer startles on repeated noise from the same source. A louder source still does.
- Changed: Rage from wounds while fleeing now triggers below 50% health (it was 20%). Rage also triggers when cornered mid-flee, and when startled while confident enough to fight the source.
- Fixed: `EAIRunawayWhenHurtSG` no longer retreats to a remembered spot while its attacker is still visible.
- Fixed: Death bookkeeping for groups no longer runs twice when SGAI is enabled, and no longer runs when it is disabled. It now also runs on the first real transition to dead, so pack cleanup after an alpha dies works.
- Fixed: Re-enraging an already enraged entity no longer replays the distressed alert sound.
- Fixed: `EAIApproachAndAttackTargetSG` no longer requests the give-up sound when it clears a target. Entity classes could get stuck trying to play that sound, which interfered with their normal behavior and caused visual glitches. Those classes no longer play it.
- Fixed: Ranged item ammo sounds keep their `Sound_start` and `Sound_loop` values when the ammo doesn't set them. Ammo sound overrides are sent to the shooting player, not the host.
- Fixed: Material overrides are no longer applied when the MaterialOverrides toggle is off. They also apply to every submesh of a renderer, not just the first.
- Fixed: `EAIFeedSG` has a minimum eat reach of 1 m, so small entity classes can start eating larger corpses.
- Fixed: The TFP_Harmony missing-mod warning now displays its message. The localization file was previously rejected on load with a warning, so the message never appeared.
- Fixed: Sky schedule dusk is always kept after dawn, including with the RealisticNoon shifts, and noon is calculated correctly when the day wraps past midnight.


# _Singularity 5.0.0

- New feature: Added a warning when the TFP_Harmony mod is missing, shown on load and on later sessions until the 0_TFP_Harmony folder is restored (see Config/buffs_harmony_warning.xml and Config/Localization.csv).
- 7DTD 3.3 compatibility: Updated ammo sound handling. The per-slot action data lookup was rewritten for the new inventory API, and the now-unused network length override was dropped, so ammo-specific sound overrides keep working.

# Singularity 4.2.0

- New feature: MinEventActionRollEntitySpeed applies a deterministic per-entity multiplier to aggro, aggro-max, and panic speeds. Walk and night speeds can be varied via optional walkMin/walkMax attributes (default 1.0, no change) since walk-cycle animations foot-slide under variation.
- Changed: MinEventActionRollEntityScale now multiplies EntityClass.SizeScale instead of replacing it. This composes cleanly with any mod that sets SizeScale, and the action is idempotent, so it can safely fire more than once.
- New feature: SG_FacingConeDegrees property for explosives. When set to a non-zero half-angle, buffs gated on the target's facing direction can suppress themselves when the target is looking away from the blast. Works on both nonlethal and lethal explosives. Example: stun grenades no longer flash a player who was turned away, while still ringing the ears and applying deafness.
- Improved: Per-entity rolls for scale, speed, and material variants now use distinct hash salts. An entity's percentile on one axis is no longer correlated with its percentile on another, so a small animal is not also always a slow one or always a particular material variant.
- Improved: blocks.xml completely restructured to be load-order agnostic. Each property class (AdvancedSkyManager, ServerPolicies, ScreenEffects, XMLExtensions) is now guarded by its own conditional and populated via prepend, rather than being created inside a single monolithic block. The SingularityConfig block itself is also only appended if it does not already exist. This means other mods can add their own properties to those classes without their patches and Singularity's colliding or overwriting each other, regardless of which loads first.
- Improved: blocks.xml documentation rewritten. RollEntityScale's entry now describes the multiplication semantics and idempotency. RollEntitySpeed's entry is new. The Non-Lethal Explosives section gained a Directional Buff Gating subsection with angle guidance and an example, plus a Limitations note explaining that facing gating does not apply to buffs applied outside of an explosion (such as a hitscan weapon adding a buff on hit).
- Improved: Material override debug logging is now behind a DEBUG conditional and uses the game's Log.Out rather than Unity's Debug.Log, so no log output appears in Release builds. Parse failures now use Log.Warning instead of Debug.LogWarning.
- Compatibility note: because the roll algorithm gained a salt parameter, existing entities will be assigned new scale, speed, and material variant values on first load. This only affects saves created before 4.2.0 and only matters if you use SG_MaterialColor / SG_MaterialFloat or RollEntityScale on your classes.

# Singularity 4.1.3

- Improved: Hysteresis in EAIFollowAlphaSG
- Fixed: Removed unwanted home-return from EAIApproachAndAttackTargetSG while keeping chase timeout.
- Fixed: Erratic behavior caused by EAIRunawayWhenHurtSG
- Improved: Ensured retreat can interrupt eating (priority-driven)
- Fixed: Edge-case NRE during entity initialisation.

# Singularity 4.1.2

- Fixed: Omitted confidence check that was causing predators to run away too easily.

# Singularity 4.1.1

- Fixed: Added guard to prevent NRE related to Twitch Integration

# Singularity 4.1.0

- Improved: Material overrides now respect an optional variantName attribute. Omitting it keeps all overrides combined into one fixed look (same visual result as before). Using distinct names creates separate variants, with deterministic pseudo-random selection per entity. Existing mods retain the same visual outcome; this just makes variant creation more intentional. See blocks.xml for details (it is much clearer there than a short changelog entry will ever be). Technically, this is a breaking change, but I released 4.0.0 so recently, that I'm treating it as an improvement when it comes to versioning. Variants in the original implementation were as good as broken in terms of usefulness anyway.

# Singularity 4.0.1

- Fixed: XML encoding

# Singularity 4.0.0

SINGULARITY REFACTOR RELEASE NOTES

OVERVIEW

This refactor represents a complete architectural overhaul of the Singularity framework. The primary focus is the introduction of the SGAI system, which replaces the previous ad-hoc group assist, target selection, and flee patches with a unified, role-based AI architecture. New systems for material overrides and entity scaling are also added. The new design prioritizes performance, consistency, and modder configurability while adding emergent behaviors such as group coordination, hunger-driven feeding, startle responses, and rage mechanics.

All previously existing features (ShaderlessFX, entity stun, non-lethal explosives, ammo sounds, screen effect overrides, server policies, advanced sky manager, and XML patch operations) remain functional with only naming convention changes. This document focuses exclusively on new or significantly reworked systems.

AI SYSTEM OVERHAUL (SGAI)

Core Data Model

The SGAI system introduces a persistent per-entity data container EData, stored in a ConditionalWeakTable keyed by EntityAlive. EData tracks the entity's group role (Solitary, Alpha, Follower), emotional state (Startled, Enraged), hunger level, digestion status, confidence scale, self-preservation flag, and references to its group and alpha.

Group Roles and Formation

Group roles are assigned through the new EAIGroupUpSG task. This task reads two parameters from its XML data: chance (0.0 to 1.0, probability of being social) and groupSize (maximum members, -1 for unlimited). On execution, the task either initializes the entity as solitary, attempts to join an existing alpha with available slots, or starts a new group as alpha. Group formation occurs once per entity and is not re-evaluated on every tick. The group size property determines how many slots the alpha has available; slots are consumed when followers join and are not freed on follower death, intentionally leading to multiple smaller groups rather than one large group.

GroupData structure stores the alpha as a WeakReference, member count, combined maximum health, slots left, shared target, shared target type set, last sense time, target lost start time, grace period (default 10 seconds), and frame-based sense detection flags. The group's member count squared is used in threat calculations.

Shared Target Coordination

A critical innovation is the group-wide shared target. When any group member detects a valid threat through EAISetTargetSG, the target is propagated to the group's SharedTarget property. Other members adopt this target via TryAdoptSharedTarget in both the target acquisition and attack tasks. Shared target persistence is governed by a grace period: if no group member reports sensing the target for the configured grace period, the group abandons it. Frame-based coordination ensures that detection status is evaluated once per frame, preventing redundant timer resets. This eliminates the need for every member to independently acquire and maintain the same target, reducing spatial queries and pathfinding requests.

Confidence and Threat Evaluation

The system replaces hard-coded fight/flee rules with a quantitative confidence model. Confidence is computed as: individual threat multiplied by confidence scale, multiplied by hunger factor (1.0 if hungry, 0.5 otherwise), multiplied by group multiplier. Individual threat for non-players is health multiplied by damage per second derived from the hand item's damage and delay. For players, individual threat is health multiplied by level (capped at 300). Group multiplier follows Lanchester's square law: member count squared. The confidence scale is a per-entity random range, configurable via the entity class property SG_AIConfidenceScale (min,max). Emotional states override confidence: enraged sets confidence to infinity, startled sets confidence to zero.

Target threat is computed similarly. For players in a party, group threat aggregates the party's average level and total health. For non-player groups, threat is the sum of individual threats multiplied by the group's member count squared. A torch threat multiplier (default 2) is applied if the target is a player holding an item tagged heldTorch, configurable via entity class property SG_AITorchThreatMultiplier. ShouldEngage returns true if the entity's confidence meets or exceeds the target's threat.

Emotional States - Startle and Rage

Two emotional states influence all AI decisions. Startle is triggered by loud noises (noisePlayerVolume above threshold) or heat damage (fire). The probability of startle is controlled by entity class property SG_AIStartleChance, and the duration by SG_AIStartleDuration (default 60 seconds). When startled, the entity flees, does not engage in combat, and cannot initiate new combat. Startle is suppressed if the entity is already enraged. Heat damage startle has a separate probability controlled by SG_AIHeatStartleChance (default 0.15).

Rage is triggered when health drops below 20 percent and a random roll succeeds against entity class property SG_AIRageChance. Rage can also be triggered by repeated stuck attempts during flee (cornered rage). Rage overrides startle, sets confidence to infinity, prevents fleeing, and enables aggressive destruction (via EAIDestroyAreaSG). Rage lasts for SG_AIRageDuration (default 120 seconds, or 8 seconds for cornered rage). A rage event plays the entity's distressed sound.

Unified Target Selection - EAISetTargetSG

This new task replaces both EAISetNearestEntityAsTarget and EAISetNearestCorpseAsTarget. It executes a single spatial query per evaluation cycle, evaluating living and corpse candidates inline. Priority scoring ranks candidates from 1 to 6: 6 = urgent flee (target is a threat but entity is not confident), 5 = cautious flee (nearby threat, not confident), 4 = engage (revenge, attacked, hostile player and confident), 3 = defend group member, 2 = hunt prey (confident), 1 = eat corpse (if hungry). The highest priority candidate is selected, with ties broken by distance.

Living targets are filtered by the class parameter, with optional hearDistMax and seeDistMax overrides. Corpse targets are filtered by corpseClass, corpseFlags, and cannibalismChance. The alwaysHungry flag forces the entity to treat corpses as targets regardless of actual hunger. The seeRequired flag enforces line-of-sight requirements. DangerDistance controls the distance at which stealth checks still apply even without direct line-of-sight.

The task also performs early evaluation of existing attack target, revenge target, and noise player before the world scan, allowing short-circuit exit when a valid high-priority target already exists. Noise players that are not immediately targeted may trigger investigation position updates with breadcrumb logic.

Approach and Attack - EAIApproachAndAttackTargetSG

This task inherits from the vanilla EAIApproachAndAttackTarget but adds group and emotional state awareness. CanExecute returns false if the entity is startled or if the target is a group member. If the entity has no personal target but belongs to a group with a valid shared target, it adopts that target. Continue checks for group membership conflicts and target validity, and attempts to adopt the shared target if the personal target is lost.

The update loop integrates ShouldEngage: if the target is lost, solitary entities abandon after a timeout, while group entities use the group's shared target grace period to determine abandonment. Attack range calculations use the hand item's range with adjustments. Pathing to the target respects the entity's movement speed and includes counter-based throttling with early checks against PathFinderThread activity. The attack execution handles group circle repositioning, mutual damaged target flag clearing, and attack timeout management.

Block Breaking and Area Destruction - SG Variants

EAIBreakBlockSG overrides CanExecute to conditionally allow block breaking based on confidence and hunger. The task returns true only if the entity is not confident against its attack target, or if it is hungry or enraged. EAIDestroyAreaSG executes only when the entity is enraged and not startled, preventing environmental destruction during flee or confusion states.

Flee Behavior - EAIRunawayFromEntitySG

This task replaces the patched vanilla flee with a comprehensive implementation. It supports filtering by entity flags (for valid flee targets) and safeFlags (for entities to ignore). Forced types, specified via the forced parameter, always trigger flee regardless of confidence. SafeDistance and DangerDistance are configurable; DangerDistance affects stealth check behavior at close range.

Startle integration: when noisePlayerVolume exceeds the hearThreshold and EData.TryStartle succeeds, the entity enters a startled state and flees for the configured duration. Stuck detection uses a 1-second window comparing actual movement against expected movement (speed multiplied by window time). If the ratio falls below 0.1, the entity is considered stuck. After up to 4 repath attempts, if stuck persists and rage chance is positive, the entity triggers cornered rage and stops fleeing. Otherwise, it attempts a random reposition.

The task integrates ShouldEngage: if confidence rises above the target's threat during flee, the entity stops fleeing and transitions to combat. It also respects group membership, never fleeing from group members. The fleeCorpses flag allows fleeing from dead bodies.

Runaway When Hurt - EAIRunawayWhenHurtSG

This task manages safe location recording and return-to-safety behavior. It is not derived from EAIRunAway; it implements its own state management. When health is above the healthPer threshold and the entity is not in danger (no active revenge target, no attack from non-group entity), it records the current position as a safe location. Updates occur only when cooldown (updateCooldown) has elapsed and the entity has moved more than updateDistance since the last recording.

When health drops below the threshold, the task paths the entity back to the last recorded safe location. If the safe location becomes invalid (e.g., block changed), it falls back to a random position. The task continues until the entity reaches the safe location or the location becomes invalid. It integrates with active flee tasks to avoid overriding them.

Hunger and Feeding

A complete hunger system is introduced. Each entity has Food and MaxFood values; MaxFood is half the entity's maximum health. Food is accumulated by eating corpses. FullUntil is stored as a world-time minute value, making hunger persistent across game sessions. The entity is hungry when the current world time exceeds FullUntil. DigestionDurationMinutes (default 240) controls how many minutes of world time pass before hunger resets.

EAIDigestSG is a passive task that runs every 10 seconds. If the entity is hungry and has food (Food equals MaxFood), it digests: Food resets to 0, FullUntil advances by digestion duration, and optionally heals the entity by the MaxFood amount (controlled by the heal property).

EAIFeedSG inherits from EAIApproachAndAttackTargetSG and targets corpses. It uses the same approach and pathing logic but adjusted for eating range (based on entity height). When in range, it plays eating animations, deals damage to the corpse (using HandItemDamage from the entity's hand item, default 35), spawns blood particle effects, and adds the damage amount to Food. It stops eating if a threat appears (revenge target, or group member being attacked). The task uses counter-based pathing and manual movement fallback.

Follow Alpha - EAIFollowAlphaSG

This dedicated task handles follower movement toward the alpha. It uses a configurable followDistance (default is half the hardcoded group radius, 25). The task employs hysteresis: it stops following when the distance drops below followDistance multiplied by 0.9, and resumes only when distance exceeds followDistance. This prevents rapid stop-start oscillation near the ideal distance.

Path recalculation occurs every 2 seconds, and only if the alpha has moved more than 5 units since the last path was set. The task continues only while the entity should follow (not solitary, not alpha, and no active shared target in the group). When stopped, the task's Continue method returns false, removing it from the execution loop.

Territorial - EAITerritorialSG

This task overrides EAITerritorial to restrict territorial roaming to solitary or alpha entities. Followers do not roam territorially; they remain with the group.

MATERIAL OVERRIDES

This is a completely new system. It allows per-entity-class material customization without code changes. Two XML properties are recognized on entity_class: SG_MaterialColor and SG_MaterialFloat. Each property requires a materialProperty attribute (the shader property name) and a value attribute (color string or float). The system parses these during EntityClassesFromXml.Load, stores them in MaterialOverrideManager.OverridesByClass, and generates all combinatorial variants.

For example, if an entity has two color overrides and one float override, six variants are generated (2x3). Variants are assigned deterministically to each entity using a hash mixer based on entityId. The same hash mixer is used for material variant selection, entity scale selection, and any other deterministic random needs. Cloned materials are cached in a dictionary keyed by (original material instance ID, variant hash) to avoid repeated instantiation and memory waste.

Material override application occurs during EntityAlive.PostInit. The system selects the variant for the entity's class, clones the shared material once per variant per original material, and applies all color and float overrides. The cloned material is reused for all entities with the same variant and original material.

ENTITY SCALING

This is also a completely new feature. A new MinEventActionRollEntityScale is provided for use in XML triggered effects. This action takes min and max attributes and sets the target entity's scale to a deterministic value between min and max, derived from the entity's ID using the same hash mixer. The scale is applied via OverrideSize and SetScale, ensuring consistency across clients and save/load cycles.

ENTITY CLASSES

All new entity classes now inherit from EntityEnemyAnimalSG, which overrides CanDamageEntity to prevent friendly fire between group members. The override checks whether the damage source is in the same group using IsInSameGroupAs; if so, it returns false, preventing damage entirely. This is a hard protection at the entity level, not an AI task filter.

New classes include: EntityAnimalChickenSG, EntityAnimalBearSG, EntityAnimalBoarSG, EntityAnimalMountainLionSG, EntityAnimalWolfSG, EntityAnimalCoyoteSG, EntityAnimalSupernaturalSG, EntityAnimalZombieBearSG, EntityAnimalDireWolfSG, EntityAnimalBossGraceSG, EntityZombieSmartSG, EntityZombieScreamerSG.

These classes are registered in EntityFactory.GetEntityType and EntityClassesFromXml.Load for assembly-qualified name resolution, preventing log spam from slow type lookups.

PERFORMANCE IMPROVEMENTS

Single-pass scanning: EAISetTargetSG issues one spatial query per cycle instead of separate living and corpse queries, halving the number of GetEntitiesAround calls.

Pathfinding throttling: All path requests check PathFinderThread.Instance.IsCalculatingPath before queuing, preventing contention on the global pathfinding thread. Follow tasks use distance thresholds and repath intervals to reduce requests. Attack tasks use counter-based throttling with early exit when CanNavigatePath returns false.

Task scheduling: EAIGroupUpSG has an 8-second execution delay, reducing group validation frequency. EAIFollowAlphaSG stops executing entirely when the follower is within the stop distance. EAIApproachAndAttackTargetSG uses emotional state early exits to skip heavy logic.

Memory allocation: All spatial queries use a single static list cleared after use. No intermediate collections are allocated during target evaluation. ConditionalWeakTable usage is limited to data storage, with direct mutation of existing objects.

Short-circuiting: CanExecute methods in attack, target, and break tasks check IsStartled and IsEnraged first, bypassing confidence calculations, spatial queries, and group checks for entities in strong emotional states.

Stuck detection: Uses a movement ratio threshold (0.1 over 1 second) instead of raw positional checks, reducing false positives and unnecessary repaths.

Batch digestion: EAIDigestSG executes digest checks every 10 seconds rather than per tick, amortizing the cost of hunger updates.

CONFIGURATION PROPERTIES

Entity class properties (read from entity_class XML):
SG_AIConfidenceScale - Vector2 (min,max) for random confidence scaling.
SG_AISelfPreservation - bool, defaults true for animals, false for zombies.
SG_AIStartleChance - float 0-1, probability of startle from noise.
SG_AIStartleDuration - seconds, default 60.
SG_AIHeatStartleChance - float 0-1, probability of startle from heat damage, default 0.15.
SG_AIRageChance - float 0-1, probability of rage on low health, default 0.
SG_AIRageDuration - seconds, default 120.
SG_AITorchThreatMultiplier - float, default 2.

XML task data parameters (used in AITask/AITarget property data strings):
EAIGroupUpSG: chance (float 0-1), groupSize (int, -1 unlimited).
EAIFollowAlphaSG: followDistance (float).
EAISetTargetSG: class (with optional hear/see overrides), corpseClass, corpseFlags, cannibalismChance, alwaysHungry, seeRequired, dangerDistance.
EAIDigestSG: heal (bool), digestDuration (int minutes).
EAIRunawayFromEntitySG: flags, safeFlags, forced (comma-separated types), safeDistance, dangerDistance, hearThreshold, hearDistance, fleeCorpses.

Material override properties (on entity_class):
SG_MaterialColor - requires materialProperty and value (color string).
SG_MaterialFloat - requires materialProperty and value (float).

New MinEvent action:
MinEventActionRollEntityScale - attributes min and max (floats).

DEPRECATED AND REMOVED FEATURES

The following previous features are now fully replaced and should be removed from mod configuration:
- Removed: The old Gregariousness system (Singularity_Gregariousness entity property and Singularity_GroupSize entity property) is replaced by the chance and groupSize parameters on EAIGroupUpSG.
- Removed: The SetAsTargetIfHurt bypass transpiler is removed; revenge targeting is now handled by the unified target scoring.
- Removed: The RunawayFromEntity no-implicit-player patch is superseded by the new flee task's flag and forced type system.
- Removed: The SetNearestCorpseAsTarget class filter and cannibalism patches are replaced by the unified corpse targeting in EAISetTargetSG.
- Removed: The assist-related SetAttackTarget patch is replaced by group shared target and defense priority (priority 3) in target scoring.

All old feature switches (e.g., EntityGregariousness, SetAsTargetIfHurt_BypassSameTypeCheck, RunawayFromEntity_NoImplicitPlayer, SetNearestCorpseAsTarget_Filters) are now obsolete and have no effect.

BREAKING CHANGES

Entity class names have changed to include the SG suffix. Mods that reference these classes in entity_class Class properties must update to the new names.

The old Singularity_Stunned CVar has been renamed to SG_CVarStunned.

The old Singularity_Sound_start and Singularity_Sound_loop ammo properties have been renamed to Sound_startSG and Sound_loopSG.

The old Singularity_IsNonlethalExplosive property has been renamed to SG_XFXIsNonlethalExplosive.

The old ShaderlessFX effect names Singularity_Snapshot and Singularity_Overlay have been renamed to SG_VFXSnapshot and SG_VFXOverlay.

The SGAI system requires that entities using group behavior inherit from EntityEnemyAnimalSG or a derived class to enable friendly fire protection. Entities not inheriting from this class will not have the CanDamageEntity override and may damage group members.

MinEventActionModifyScreenEffect color attribute now only affects SG_VFXOverlay. I added this attribute specifically for the shaderless overlay. It has no effect on vanilla screen effects like Dark or Hot3.

The Config class's CheckFeatureStatus method now requires the class parameter for feature checks; the overload without class is deprecated.

MIGRATION NOTES

I am not going to write a full migration guide here. Read the updated blocks.xml file thoroughly. It contains all the new properties and task parameters documented in-place. Then take a look at how I updated Natural Selection to use these new systems for real-world examples. If you still have questions, you know how to reach me.

# Singularity 3.0.2

- Fixed: Assist radius sometimes applying incorrectly or using stale data
- Improved: Performance and memory usage of group AI scans
- Improved: Robustness of group tracking

# Singularity 3.0.1

- Improved: Compatibility with other mods

# Singularity 3.0.0

- 7DTD 3.0 compatibility: Updated for 7DTD 3.0.
- New feature: Override Trader Schedule switch

# Singularity 2.0.0

Advanced Sky Manager changes:
- New feature: The visual start and end times of Blood Moons are now configurable (see blocks.xml).
- Improved: Reworked trader opening/closing times. They can now be configured using a digital clock format like in vanilla, and they are auto-adjusted as needed when Realistic Noons is enabled (see blocks.xml). They are also more robust and fail gracefully if badly configured.
- Improved: Fixed typo in blocks.xml and reworded a little bit.
- Fixed: NullReferenceException when joining dedicated servers.
- Fixed: Time of trader close warning not updated correctly.

# Singularity 1.6.0

- New feature: some math functions in XML. See blocks.xml for details, and remember: with great power comes great responsibility.
- 7DTD 2.6 compatibility: Updated for 2.6 stable.
- Fixed: Mismatching end of blood moons when using the Advanced Sky Manager.

# Singularity 1.5.0

- New feature: An AdvancedSkyManager section. Read blocks.xml for details.

# Singularity 1.4.0.2

- Changed: Renamed folder to avoid locale issues with applications like Wabbajack

# Singularity 1.4.0.1

- Fixed: Set AllowSpawnNearBackpack to default before closing to avoid issues

# Singularity 1.4.0.0

- New feature: NoRespawnNearBackpack server policy

# Singularity 1.3.0.1

- Fixed: Gregariousness: Group counter-attacking behavior not triggering when playing offline.
- Improved: Examples in blocks.xml

# Singularity 1.3.0.0

- New feature: Groups of gregarious entities can now be capped in size using a Singularity_GroupSize property (read blocks.xml for details).
- Improved: Updated documentation about Singularity_Gregariousness.

# Singularity 1.2.0.0

- New feature: A ServerPolicies section in blocks.xml, with the first policy (and likely only one ever), which allows servers to dictate the Brightness (OptionsGfxBrightness) of clients when they join.
- Improved: Reworked gregariousness. Gregarious entities now travel from further away to join other gregarious entities of their type.
- Fixed: Inline documentation in blocks.xml regarding cannibalism.
- Changed: Officially dropped backward compatibility (got enough on my plate, sorry).
- Improved: Other minor improvements and optimizations.
- Improved: Tidied things up in the source enough to be worth a mention, but unless you are a GitHub rat you won't care about this one.

# Singularity 1.1.0.1

- Fixed: Made NetPackageItemActionSound.GetLength() dynamic to prevent disconnections in multiplayer and for optimization
- Improved: ItemActionRanged_Patches.UpdateSounds sends NetPackages only when needed
- Fixed: Errors when dedicated servers load

# Singularity 1.1.0.0

- New feature: Five new entity-AI-related features that give entities more advanced decision-making (see blocks.xml for more info). For reference: New entity class types, EntityGregariousness, SetAsTargetIfHurt_BypassSameTypeCheck, RunawayFromEntity_NoImplicitPlayer, SetNearestCorpseAsTarget_Filters.

# Singularity 1.0.1.3

- Fixed: Custom ammo sounds always applied, even with normal ammo (regression from 1.0.1.2).
- Improved: Performance improvements.

# Singularity 1.0.1.2

- Fixed: Custom ammo sounds feature breaking silencers

# Singularity 1.0.1.1

- Fixed: Click in ear ringing sound loop

# Singularity 1.0.1.0

- New feature: Ringing ears sound loop
