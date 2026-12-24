# XFX 4.0.1

- Fixed: Stun grenades could never be crafted while crafting progression was on. The explosives crafting skill now unlocks them at level 16, the same level as contact grenades, and they appear in that skill's unlock list with their unlock level.
- Fixed: Flash Thunder Grenade ammo and its box of 100 could never be crafted while crafting progression was on. The Shotgun Messiah book that unlocks slugs now unlocks both, and the box now lists that book as its unlock source.


# XFX 4.0.0

- Changed: XFX now requires Singularity 7.0.0 or later and posts a red chat warning on every load when it is missing or outdated.
- New feature: World settings (optional, need Gears, in the Mods tab when you load a save or start a new game): explosion injuries on or off, a separate chance for each explosion injury (stun, broken arm, broken leg, concussion, deafness), deafness duration, Flash Thunder self-deafness chance, enemy stun duration, melee knockdown of stunned enemies, concussion and deafness chance for players hit by stun weapons, and blood splatter from storm damage.
- New feature: Personal settings that each player picks for themselves (optional, need Gears, in the Mods menu, applied on the next world load): white or black stun flash, stun camera shake, drowning screen effect, burning screen effect, and the heartbeat while drowning or burning.
- New feature: Six loading screen tips.
- Improved: Deafness now uses Singularity's deafness effect. Its duration, icon and description are unchanged.
- Improved: The mod is now listed as XFX, with a new description and a link to its mod page.
- Improved: Reworded the ear muffs and Flash Thunder ammo descriptions, and every French text now addresses the player the same way.
- Improved: The loading screen tip is now translated into every supported language.
- Fixed: An explosion could only give one injury. Each injury now rolls separately at its own chance.
- Fixed: A stun grenade could not give a concussion and deafness at the same time.
- Fixed: Flash Thunder hits chose the full or partial flash from the victim's last stun grenade instead of where they were looking. The full flash now only applies when the victim faces the shooter.
- Fixed: After a stun grenade hit, critical hit effects could stop applying for good.
- Fixed: Players hit by a stun grenade or Flash Thunder were slowed far more than intended. They now move 90% slower and attack 50% slower.
- Fixed: Zombies and animals recovering from a stun were slowed far more than intended. They now move and attack at half speed.
- Fixed: Zombies and animals stunned more than once could stop being knocked down by melee hits.
- Fixed: The heartbeat kept playing long after a fire went out or you stopped drowning. It now stops right away.
- Fixed: Part of the Flash Thunder muzzle flash was switched off the moment it appeared.
- Fixed: God mode did not end stun grenade effects.
- Fixed: Loading screen tip titles.


# XFX 3.2.0

- New feature: A flashbang now also affects you when you look away from it. You get a short flash, and a weaker version of the disorientation effect if it deafens you. Ear muffs prevent the disorientation.
- Changed: The camera shakes about a third as much when you look away from the blast.
- Improved: Updated localizations.

# XFX 3.1.0

- New feature: The flash of a stun grenade only affects you if you face the explosion (a cone of roughly 120 degrees). Ringing ears, deafness and camera shake apply either way.
- Improved: Other mods can now change the same Singularity settings without conflicts, whatever the load order.

# XFX 3.0.0

- Changed: Updated to work with Singularity 4.0.0

# XFX 2.0.0

- 7DTD 3.0 compatibility: Updated for 7DTD 3.0.

# XFX 1.1.3

- Improved: Tighter XPath expressions to prevent all zombie projectiles from applying explosion effects and improve compatibility with other mods

# XFX 1.1.2.0

- Changed: Lowered the base duration of deafness from 5 minutes to 1
- New feature: A long version of deafness (10 minutes) that occurs when a player is deafened again while a deafness effect is already in place
- Fixed: Minor issue with stun stacking
- Fixed: After-stun slow effect making zeds skate for a few seconds

# XFX 1.1.1.0

- 7DTD 2.5 compatibility: Updated for 2.5b18.

# XFX 1.1.0.1

- Fixed: Deafness not getting removed correctly (oops)

# XFX 1.1.0.0

- Changed: Halved the duration of Deafness
- Changed: Slightly increased the duration of Flash Bang VFX
- Changed: Slightly increased the duration of non-player entity stun
- Changed: Slightly lowered speed penalty from Flash Bang stun for both players and non-players (actual stun unaffected)
- Improved: Made ringing ears sound loop and fadeout when the buff ends
- Fixed: Ringing ears sound stacking