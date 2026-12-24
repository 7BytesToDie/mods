# Singularity

Singularity is a framework for 7 Days to Die mods. It gives XML modders the kind of power that normally takes C#, from AI and game mechanics to effects and the patching itself.

If you're a player, you don't need any of this. Install Singularity when another mod asks for it, and you're done. On its own it changes nothing.

The rest of this page is for mod authors.

## Getting started

### What your players need

Singularity contains a DLL, so Easy Anti-Cheat must be disabled. In multiplayer, install it on the server and on the clients. Singularity 8 needs 7 Days to Die 3.5.

### Turning a feature on

Most features are off until a mod turns them on. The switches are properties of a block named `SingularityConfig`, grouped in classes: `XMLExtensions`, `ScreenEffects`, `ServerPolicies` and `AdvancedSkyManager`.

Put this in your mod's `blocks.xml`. It creates the block and the class if they aren't there yet, so it works whether your mod loads before or after Singularity:

```xml
<conditional>
	<if cond="xpath('/blocks/block[@name=&quot;SingularityConfig&quot;]') == null">
		<append xpath="/blocks">
			<block name="SingularityConfig">
				<property name="Extends" value="terrDesertGround"/>
			</block>
		</append>
	</if>
</conditional>
<conditional>
	<if cond="xpath('/blocks/block[@name=&quot;SingularityConfig&quot;]/property[@class=&quot;XMLExtensions&quot;]') == null">
		<append xpath="/blocks/block[@name='SingularityConfig']">
			<property class="XMLExtensions"/>
		</append>
	</if>
</conditional>

<append xpath="/blocks/block[@name='SingularityConfig']/property[@class='XMLExtensions']">
	<property name="SGAI" value="true"/>
	<property name="MaterialOverrides" value="true"/>
</append>
```

Always use `<append>` for your values. Singularity adds its defaults at the top of each class with `<prepend>`, so appended values come later and win.

Only turn on what your mod uses, and never set a switch to `false`: another mod may need it.

### Features at a glance

| Feature | Switch |
|---|---|
| Animal and zombie AI | `SGAI` in `XMLExtensions` |
| Speed that matches the numbers | `SpeedAnimSync` in `XMLExtensions` |
| Recolored entities | `MaterialOverrides` in `XMLExtensions` |
| Stunned entities | `EntityStun` in `XMLExtensions` |
| Non-lethal explosives | `NonlethalExplosives` in `XMLExtensions` |
| Ammo-specific sounds | `AmmoSounds` in `XMLExtensions` |
| Screen snapshot and color overlay | `ShaderlessFX` in `XMLExtensions` |
| Drowning, burning and blood overlays | `ScreenEffects` class, plus `ShaderlessFX` |
| Day and night cycle | `Enabled` in `AdvancedSkyManager` |
| Brightness and respawn rules | `ServerPolicies` class |
| `sgop` patch command | always on |
| Random size and speed | always on |
| Facing requirement, deafness buff, per-player settings | always on |

### Names that end in ", Singularity"

The game only looks for actions and requirements in its own code unless you say otherwise. For the ones Singularity adds, write the assembly name after a comma, exactly as in the examples on this page: `action="RollEntityScale, Singularity"`.

A requirement needs this most of all. The game silently drops one it can't find, and your effect then fires with no condition.

### Checking that Singularity is there

If your mod can work without it, or needs a certain version, test for it:

```xml
<conditional>
	<if cond="mod_version('Singularity') &lt; version(8, 0, 0)">
		<!-- Warn the player here. -->
	</if>
</conditional>
```

## Math in XML patches

`sgop` is a patch command that changes a number relative to what is already there. With `<set>` you overwrite the value another mod chose. With `sgop` you can make it 50% bigger, whatever it is. It works in any config file.

```xml
<sgop xpath="/items/item[@name='meleeToolBone']/effect_group/passive_effect[@name='BlockDamage']/@value"
      operation="multiplyInt(1.5)"/>
```

| Attribute | Meaning |
|---|---|
| `xpath` | Required. Must select attributes or text, not elements. |
| `operation` | Required. One of the operations below, as `name(parameter)`. |
| `segment` | Optional. A regular expression. Only the matching part of the value changes, and the rest stays exactly as it was. |
| `group` | Optional, default 1. Which capture group of `segment` to change. 0 is the whole match. |

### Operations

If the value is a comma-separated list, each number in it is changed on its own, and anything that isn't a number is left alone.

| Operation | Result |
|---|---|
| `addInt(n)`, `addFloat(n)` | Adds n |
| `subtractInt(n)`, `subtractFloat(n)` | Subtracts n |
| `multiplyInt(n)`, `multiplyFloat(n)` | Multiplies by n |
| `divideInt(n)`, `divideFloat(n)` | Divides by n |
| `exponentiateInt(n)`, `exponentiateFloat(n)` | Raises to the power of n |
| `clampInt(min,max)`, `clampFloat(min,max)` | Keeps the value between min and max |
| `scalePercent(n)` | Multiplies by n / 100 |
| `floor(n)`, `ceil(n)` | Replaces the value with n, rounded down or up |
| `appendText(text)` | Adds text at the end of the whole value |
| `prependText(text)` | Adds text at the start of the whole value |

The `Int` versions round the result.

`appendText` doesn't add a comma for you. Write `appendText(,zombie)` to turn `edible` into `edible,zombie`.

### Changing part of a value

This changes only the group size inside a long `AITask` value:

```xml
<sgop xpath="/entity_classes/entity_class[@name='animalWolf']/property[@name='AITask']/@value"
      operation="multiplyInt(1.5)"
      segment="groupSize=(\d+)" group="1"/>
```

If nothing matches, the value stays as it is and the game says nothing.

### Using a Gears setting

If your mod has [Gears](https://www.nexusmods.com/7daystodie/mods/4017) settings, `sgop` can read them:

```xml
<conditional>
	<if cond="mod_loaded('Gears')">
		<sgop xpath="/entity_classes/entity_class[@name='animalWolf']/property[@name='MoveSpeedAggro']/@value"
		      operation="scalePercent(modsetting('MyMod','World','Animals.WolfSpeed'))"/>
	</if>
</conditional>
```

Keep these inside `mod_loaded('Gears')`. Without Gears, or with a setting Gears doesn't know, the file stops loading with an error. A World setting is written `Category.Setting`, a Global one `Tab.Category.Setting`.

## Animal and zombie AI

SGAI is a set of AI tasks that work together. Entities size up a target before attacking, form groups with a leader, get hungry, eat corpses, panic at loud noises, and stalk players who aren't looking.

Turn it on with `SGAI` in `XMLExtensions`. Then use its tasks in an entity class, by the names below. Natural Selection is built on this and makes a good real example.

```xml
<property name="AITask" value="
	BreakBlockSG|
	RunawayFromEntitySG flags=Player,Zombie,Animal,Bandit;safeFlags=Timid;safeDistance=60|
	RunawayWhenHurtSG healthPer=0.5|
	ApproachAndAttackTargetSG class=EntityAlive,10|
	FeedSG|
	FollowAlphaSG|
	Look|
	Wander|
	DigestSG heal=true|
	GroupUpSG chance=0.95;groupSize=8|
"/>
<property name="AITarget" value="
	SetTargetSG class=EntityAlive,40,0;corpseFlags=edible,zombie
"/>
```

Tasks are separated by `|`, and the ones higher up take priority. A task's parameters follow its name, separated by `;`.

### Fight or flee

Before a fight, the entity compares two numbers:

- **Threat** is how dangerous the target is: its health times its damage per second. A player's level counts instead of damage, up to 300. A group counts as its number of members squared.
- **Confidence** is how strong the entity feels: its own threat, halved while it isn't hungry. For a group it is multiplied by the number of members squared, so a pack of three feels nine times as strong as one.

If confidence is higher, it fights. If not, it flees. Two moods override this:

- **Startled:** it always flees. Loud noises and fire can startle it.
- **Enraged:** it always fights. Being wounded below 50% health while fleeing, getting cornered, or hearing a loud noise from something it thinks it can beat can enrage it.

Entities with `SG_AISelfPreservation` set to `false` skip all this and always fight.

### Entity class properties

| Property | Default | What it does |
|---|---|---|
| `SG_AISelfPreservation` | true, but false for zombies, zombie animals, dire wolves and Grace | Whether it can be scared off at all |
| `SG_AIConfidenceFactor` | 1,1 | A minimum and maximum. Each entity rolls a value between them that multiplies its confidence while it is alone. |
| `SG_AIStartleChance` | 0 | Chance from 0 to 1 to be startled by a loud noise |
| `SG_AIStartleDuration` | 60 | How long it stays startled, in seconds |
| `SG_AIHeatStartleChance` | 0.15 | Chance from 0 to 1 to be startled by fire damage |
| `SG_AIRageChance` | 0 | Chance from 0 to 1 to become enraged |
| `SG_AIRageDuration` | 120 | How long rage lasts, in seconds. Rage from being cornered always lasts 8. |
| `SG_AITorchThreatMultiplier` | 2 | How much scarier a player holding a torch is |
| `SG_AIPlayerLevelThreatMultiplier` | 1 | How much a player's level matters. 0 ignores it, 2 doubles its share. |
| `SG_AIChaseTimeout` | none | How long it chases a target, in seconds. Replaces the chase time in the `class` parameter of `ApproachAndAttackTargetSG`. |
| `SG_AIChaseWhileVisible` | false | When true, a chase only times out after the entity loses sight of its target, so you have to shake it off, not just outlast it |

### Groups

`GroupUpSG` decides once per entity whether it lives in a group. It then joins a nearby group with a free place, or starts its own and leads it. If the leader dies, the others are on their own.

| Parameter | Default | Meaning |
|---|---|---|
| `chance` | 0 | Chance from 0 to 1 to be a group animal |
| `groupSize` | -1 | Most members a group can have. -1 is unlimited. |

`FollowAlphaSG` keeps followers near their leader, unless the group is hunting something. `followDistance` (default 25 meters) sets how far they can stray.

Group members share targets and never attack each other. `TerritorialSG` is the vanilla Territorial task, but only loners and leaders use it.

### Choosing a target

`SetTargetSG` goes in `AITarget`. It looks for living targets and corpses in one go and picks the most urgent.

| Parameter | Default | Meaning |
|---|---|---|
| `class` | none | What it hunts, in groups of three: class, hearing distance, sight distance. Only the sight distance has an effect at the moment, and 0 keeps the entity's normal one. Example: `EntityAlive,40,0` |
| `excludeFlags` | none | Living targets to ignore, by entity flag, such as `Animal,Zombie` |
| `seeRequired` | true | Whether it needs to see the target |
| `dangerDistance` | 4.5 | Within this distance it notices targets it can't see, even sneaking players, in meters |
| `corpseFlags` | none | Corpses it eats, by entity flag, such as `edible,zombie` |
| `corpseClass` | none | Corpses it eats, by class |
| `corpseRadius` | 50 | How far it looks for corpses, in meters |
| `cannibalismChance` | none | Chance from 0 to 1 that this entity eats its own kind |
| `alwaysHungry` | false | Never gets full |

It only eats corpses if you set `corpseFlags`, `corpseClass` or `cannibalismChance`. With `cannibalismChance` alone, it eats nothing but its own class.

### Attacking

`ApproachAndAttackTargetSG` replaces the vanilla attack task. It checks confidence first, and members of a group join in on the group's target. It takes the vanilla `class` parameter, such as `class=EntityAlive,10`, where the number is the chase time in seconds. A value of 0 doesn't mean "forever".

`LeapSG` is the vanilla Leap, but it waits for a target that is in range and not running.

`BreakBlockSG` and `DestroyAreaSG` keep calm animals from chewing through your base. The first breaks blocks only when the entity is hungry, enraged or not confident, the second only when it is enraged. For entities with `SG_AISelfPreservation` set to `false`, use the vanilla `BreakBlock` and `DestroyArea` instead.

### Fleeing

`RunawayFromEntitySG` flees from threats, loud noises and, if you like, corpses.

| Parameter | Default | Meaning |
|---|---|---|
| `flags` | none | What it can be scared of, by entity flag. Add `Corpse` to include dead bodies. |
| `safeFlags` | none | What it never flees from, by entity flag |
| `forced` | none | Classes it always flees from, however confident it is |
| `safeDistance` | 38 | How far it wants to get, in meters |
| `dangerDistance` | 4.5 | Within this distance it notices animals and zombies it can't see, in meters. Players can still sneak. |
| `hearThreshold` | 8 | How loud a noise must be to startle it |
| `hearDistance` | same as `safeDistance` | How far away it can be startled by noise, in meters |

`RunawayWhenHurtSG` covers damage from something the entity can't see. It goes back to the last place where it felt safe.

| Parameter | Default | Meaning |
|---|---|---|
| `healthPer` | 1 | Retreats below this share of its health, from 0 to 1. At 1, any damage counts. |
| `updateDistance` | 30 | How far it must move before it remembers a new safe place, in meters |
| `updateCooldown` | 10 | Least time between two safe places, in seconds |
| `minSafeDistance` | 30 | Least distance to a safe place for it to be worth running to, in meters |

### Hunger

An entity is hungry until it has eaten enough. `FeedSG` makes it walk to a corpse and eat, and stop if something threatens it. `DigestSG` then fills it up for a while and can heal it.

| Parameter of `DigestSG` | Default | Meaning |
|---|---|---|
| `heal` | true | Whether a full meal heals it |
| `digestDuration` | 240 | How long it stays full, in game minutes |

`InvestigateCorpseSG` makes an entity approach a corpse out of curiosity. It may get startled by it and run. It looks at the same corpse at most once every 120 seconds. Put it below `FeedSG`, so hungry entities eat first.

### Stalking

`StalkPlayerSG` makes an entity creep up on players and freeze while someone is looking at it. After three seconds of being watched up close, or aimed at, it either attacks or backs off, depending on its confidence. If the leader of a pack is a stalker, so is the whole pack.

It is controlled by entity class properties, not parameters:

| Property | Default | What it does |
|---|---|---|
| `SG_AIStalkChance` | 0 | Chance from 0 to 1 that an entity is a stalker |
| `SG_AIStalkMinDistance` | 15 | How close it creeps, in meters |
| `SG_AIStalkCountdownDistance` | 20 | Within this distance it slows down, its footsteps go silent, and being looked at starts the countdown |
| `SG_AIStalkDetectionRange` | its sight distance, at least 50 | How far away it notices players, in meters |
| `SG_AIStalkHearThreshold` | 10 | How loud a player must be for it to hear them |

### Entity classes

Use these as the `Class` of an entity class. All but the chicken and the two zombies also protect group members from each other's attacks.

- `EntityAnimalChickenSG`
- `EntityAnimalBearSG`
- `EntityAnimalBoarSG`
- `EntityAnimalMountainLionSG`
- `EntityAnimalWolfSG`
- `EntityAnimalCoyoteSG`
- `EntityAnimalSupernaturalSG`
- `EntityAnimalZombieBearSG`
- `EntityAnimalZombieDogSG`
- `EntityAnimalDireWolfSG`
- `EntityAnimalBossGraceSG`
- `EntityZombieSmartSG`
- `EntityZombieScreamerSG`

## Entity looks and movement

### Random size

`RollEntityScale` gives each entity its own size. The same entity always gets the same size, for every player and after every reload. It multiplies `SizeScale`, so it works together with mods that change that.

```xml
<triggered_effect trigger="onSelfFirstSpawn" action="RollEntityScale, Singularity"
                  variance="15" healthMode="BySize" scaleHarvest="100"/>
```

| Attribute | Default | Meaning |
|---|---|---|
| `variance` | none | Percent bigger or smaller, from 0 to 100. Replaces `min` and `max`. |
| `min`, `max` | 0.9, 1.1 | Smallest and largest multiplier |
| `scaleHarvest` | 0 | How much size changes what you harvest, from 0 to 100 percent |
| `healthMode` | Vanilla | `BySize`: health follows size. `Both`: health follows size, plus the random variation vanilla uses. `Vanilla`: size doesn't matter. |

`BySize` and `Both` also need this effect group in the entity class, which applies the health:

```xml
<effect_group name="SizeHealthBonus">
	<passive_effect name="HealthMax" operation="perc_set" value="1"/>
	<passive_effect name="HealthMax" operation="perc_add" value="@_SG_SizeBonus"/>
</effect_group>
```

The rolled size is in the cvar `_SG_SizeMultiplier`, if your buffs want to react to it.

### Random speed

`RollEntitySpeed` does the same for running speeds. Size and speed are rolled separately, so small doesn't always mean slow.

```xml
<triggered_effect trigger="onSelfFirstSpawn" action="RollEntitySpeed, Singularity" min="0.9" max="1.1"/>
```

| Attribute | Default | Meaning |
|---|---|---|
| `min`, `max` | 0.9, 1.1 | Slowest and fastest multiplier while chasing or panicking |
| `walkMin`, `walkMax` | 1, 1 | The same for walking. Feet can slide if you change this, so test it first. |

Fire it only once per entity. Each time multiplies the speed again.

### Speed that matches the numbers

In vanilla, an entity moves as fast as its animations carry it, and `MoveSpeedAggro` only picks how much of the run animation plays. A vanilla bear with a value of 1.9 covers about 6 blocks per second.

With `SpeedAnimSync` on, a class that sets `SG_SpeedAnimSync` to `true` moves at its real `MoveSpeed` values in blocks per second. The animation plays faster or slower to match.

```xml
<property name="SG_SpeedAnimSync" value="true"/>
<property name="MoveSpeedAggro" value="9, 11"/>
```

- Classes that extend this one inherit the property. Set it to `false` in those that keep vanilla speed values.
- Bigger entities run faster and smaller ones slower, by the square root of their size.
- The game caps ground speed at 20 blocks per second.

### Recolored entities

With `MaterialOverrides` on, you can change colors and other shader values of an entity class without a new model.

```xml
<entity_class name="animalBear">
	<property name="SG_MaterialColor" materialProperty="_Color" value="8B4513" variantName="brown"/>
	<property name="SG_MaterialFloat" materialProperty="_Glossiness" value="0.8" variantName="brown"/>
	<property name="SG_MaterialColor" materialProperty="_Color" value="A0522D" variantName="light"/>
	<property name="SG_MaterialFloat" materialProperty="_Glossiness" value="0.3" variantName="light"/>
</entity_class>
```

- `SG_MaterialColor` sets a color and `SG_MaterialFloat` a number. `materialProperty` is the shader's name for it.
- Each `variantName` is one look, and each entity always keeps the look it was given. Without a `variantName`, everything combines into a single look.

### Stunned entities

With `EntityStun` on, an entity whose cvar `SG_CVarStunned` is above 0 stops moving and turning. It can still hit anything within reach.

Add and subtract instead of setting the value, so stuns from different mods stack:

```xml
<triggered_effect trigger="onSelfBuffStart" action="ModifyCVar" cvar="SG_CVarStunned" operation="add" value="1"/>
<triggered_effect trigger="onSelfBuffRemove" action="ModifyCVar" cvar="SG_CVarStunned" operation="subtract" value="1"/>
```

## Weapons and effects

### Non-lethal explosives

With `NonlethalExplosives` on, an explosive can deal no damage and only apply its buffs, for stun grenades, smoke or fear.

```xml
<item name="myStunGrenade">
	<property class="Explosion">
		<property name="RadiusEntities" value="8"/>
		<property name="Buff" value="myStunBuff,myBlindBuff"/>
	</property>
	<property name="SG_NonlethalExplosive" value="true"/>
	<property name="SG_FacingConeDegrees" value="60"/>
</item>
```

Everyone within `RadiusEntities` who has a clear line to the blast gets the buffs. Solid blocks protect them.

`SG_FacingConeDegrees` is optional and also works on normal explosives. It checks whether each victim was looking at the blast, and sets the cvar `_SG_ExplosionInFront` to 1 or 0. Your buff can test it, so a flash doesn't blind someone who looked away:

```xml
<triggered_effect trigger="onSelfBuffStart" action="AddBuff" buff="myFlashBuff">
	<requirement name="CVarCompare" cvar="_SG_ExplosionInFront" operation="Equals" value="1"/>
</triggered_effect>
```

The number is half the cone. 90 covers everything in front of them, 60 is a good middle ground, and 45 means they looked almost straight at it. Only use the cvar in buffs that come from such an explosive, because it keeps its value afterwards.

### Facing requirement

`SG_IsFacing` passes when an entity is looking toward the other one in the event. This shell blinds only victims who face the shooter:

```xml
<triggered_effect trigger="onSelfAttackedOther" action="AddBuff" target="other" buff="myBlindBuff">
	<requirement name="SG_IsFacing, Singularity" target="other" cone="60"/>
</triggered_effect>
```

| Attribute | Default | Meaning |
|---|---|---|
| `target` | self | Whose view is checked. `self` is the owner of the effect, `other` or `instigator` the other entity. |
| `cone` | 60 | Half the cone in degrees, above 0 and up to 180 |

Write `!SG_IsFacing, Singularity` for the opposite. It fails when the event has no other entity, such as when a buff starts on its own.

### Ammo-specific sounds

With `AmmoSounds` on, ammo can change the firing sound of the weapon it's loaded in. Every player hears it.

```xml
<item name="ammo762mm">
	<property name="Sound_startSG" value="weapon_rifle_silenced_fire"/>
	<property name="Sound_loopSG" value=""/>
</item>
```

### Deafness and stock sounds

`SG_buffDeafness` muffles most of the game's audio for a player for 60 seconds. If they get it again before it ends, it lasts 10 minutes. It has its own icon and text, and ends on death.

```xml
<triggered_effect trigger="onSelfBuffStart" action="AddBuff" buff="SG_buffDeafness"/>
```

Gear can protect against it:

```xml
<passive_effect name="BuffResistance" operation="base_add" value="1" tags="SG_buffDeafness"/>
```

There are three sounds you can use too:

- `SG_RingingEars`: ringing ears, looping
- `SG_LoudBang`: a very loud bang that zombies can hear
- `SG_FastHeartbeat`: a fast heartbeat, looping

## Screen effects

With `ShaderlessFX` on, `ModifyScreenEffect` gets two more effects:

- `SG_VFXSnapshot` freezes what the player sees and lays it over the screen.
- `SG_VFXOverlay` covers the screen in a color. Set it with `color`, as a hex value or a color name.

```xml
<triggered_effect trigger="onSelfBuffStart" action="ModifyScreenEffect"
                  intensity="1" fade="0.5" effect_name="SG_VFXSnapshot"/>
<triggered_effect trigger="onSelfBuffStart" action="ModifyScreenEffect"
                  intensity="0.3" fade="0.5" effect_name="SG_VFXOverlay" color="FF0000AA"/>
```

`intensity` goes from 0 to 1, and `fade` is in seconds.

### Replacing vanilla overlays

These go in the `ScreenEffects` class and need `ShaderlessFX` as well.

| Property | Default | What it does |
|---|---|---|
| `DisableBloodDropsOverlay` | false | Removes the blood drops when a player takes damage |
| `UseCustomDrowningEffects` | false | Drowning fades to black instead of showing blood drops |
| `UseCustomBurningEffects` | false | Burning tints the screen red instead of showing blood drops |
| `DisableCustomDrowningEffectsCVar` | none | Name of a cvar that turns the drowning effect off for a player when it isn't 0 |
| `DisableCustomBurningEffectsCVar` | none | The same for burning |

## Settings for each player

In multiplayer, players get the server's XML, so `modsetting()` always gives them the server's value. `SetCVarFromGearsSetting` reads a Global Gears setting on the player's own machine instead, and stores it in a cvar your buffs can test.

```xml
<triggered_effect trigger="onSelfEnteredGame" action="SetCVarFromGearsSetting, Singularity"
                  cvar=".myModFlashBlack" mod="MyMod" setting="General.Visuals.FlashColor"
                  values="White=0,Black=1" default="0"/>
```

| Attribute | Meaning |
|---|---|
| `cvar` | Required. Must start with a dot, which keeps it on the player's machine. |
| `mod` | Required. The `Name` in your `ModInfo.xml`. |
| `setting` | Required. `Tab.Category.Setting` |
| `values` | Turns saved values into numbers. Leave it out for a slider. |
| `default` | Required. Used when the player never changed the setting or doesn't have Gears. |

- Put it on the player's entity class, such as `playerMale`, so it runs every time a world loads.
- Make 0 mean your default behavior, because the cvar is 0 until the action runs.
- Settings are read again when a world loads, so give yours `<RestartScope scope="Reload"/>` in `ModSettings.xml`.

## Day, night and blood moons

Everything here goes in the `AdvancedSkyManager` class, and nothing happens until `Enabled` is `true`.

| Property | Default | What it does |
|---|---|---|
| `Enabled` | false | Turns all of this on |
| `DawnHour`, `DuskHour` | 5, 20 | When day and night start, from 0 to 23. Replaces the server's day length setting. |
| `RealisticNoon` | true | Shifts dawn and dusk if needed, so that noon falls between 11:00 and 13:00. Also keeps dawn between 3 and 12 and dusk between 12 and 23. |
| `RealisticSunPath` | true | Moves the sun across the sky as it would in real life, based on latitude and day length |
| `Latitude` | 41 | From -70 to 70. Used by `RealisticSunPath`. |
| `BloodmoonVisibleDuskOffset` | -4 | When the red sky starts, in hours from dusk |
| `BloodmoonVisibleDawnOffset` | 0 | When the red sky ends, in hours from dawn. Vanilla uses 2. |
| `OverrideTraderSchedule` | true | Uses the trader hours below |
| `TraderOpenTime`, `TraderCloseTime` | 5:05, 19:50 | Trader hours. The closing warning comes 5 minutes earlier. |
| `AdjustRestorePowerQuestStartTimes` | true | Restore Power quests can start from dusk until halfway through the night. When off, it's 22:00 to 01:00. |

## Server rules

These go in the `ServerPolicies` class and apply to every player on the server.

| Property | Default | What it does |
|---|---|---|
| `EnforceBrightness` | false | Locks everyone's brightness |
| `TargetBrightness` | 0.5 | The brightness to lock it to, from 0 to 1 |
| `NoRespawnNearBackpack` | false | Removes the option to respawn near your backpack. "Respawn Now" uses a random starting point instead, and bedrolls still work. |

## Testing your mod

These console commands help while you're testing:

- `sgroll list` lists the animals that rolled a size or speed, and `sgroll inspect <id>` shows one in detail.
- `sgstalk list` lists the entities that are stalking right now, and `sgstalk inspect <id>` shows one in detail.
- `sgstalk spawn <class> [distance]` spawns a stalker in front of you, 25 meters away unless you say otherwise.

If a number in your config can't be read, the log has an error that names the property.

## Updating from an older version

The old names no longer work.

| Old | Use instead |
|---|---|
| `singularity_op` | `sgop` |
| `Singularity_Gregariousness`, `Singularity_GroupSize` | `chance` and `groupSize` of `GroupUpSG` |
| `SG_AIConfidenceScale` | `SG_AIConfidenceFactor` |
| `fleeCorpses` of `RunawayFromEntitySG` | `Corpse` in its `flags` |
| `Singularity_Stunned` | `SG_CVarStunned` |
| `Singularity_Sound_start`, `Singularity_Sound_loop` | `Sound_startSG`, `Sound_loopSG` |
| `Singularity_IsNonlethalExplosive`, `SG_XFXIsNonlethalExplosive` | `SG_NonlethalExplosive` |
| `Singularity_Snapshot`, `Singularity_Overlay` | `SG_VFXSnapshot`, `SG_VFXOverlay` |
| `bbxfx_ringingEars`, `bbxfx_loudBang`, `bbxfx_fastHeartbeat` | `SG_RingingEars`, `SG_LoudBang`, `SG_FastHeartbeat` |
| Entity classes without `SG` at the end | The same name with `SG` |
