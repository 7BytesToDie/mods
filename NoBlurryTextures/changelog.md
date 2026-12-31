# No Blurry Textures 1.4.0

- New feature: Textures that a mod author left uncompressed are now compressed in the copies this mod makes, so they take about a quarter of the video memory. This covers textures of 512 pixels or more that are shown on models. Making these copies takes longer than before, and the original files are still never changed.
- New feature: Mods that load their assets through Addressables, Unity's newer way of packing them, are now covered too. Before, their textures were left as they were.
- New feature: Mods packed with LZMA, a compression that is small but slow to open, now get a copy that opens faster, even when their textures are fine. These copies take more disk space than the originals, and none are made when the disk is nearly full.
- Improved: "nbt mods" and the stats file now also list each mod's uncompressed textures and their size.
- Improved: When a mod no longer needs a copy, for example because its author fixed the textures, the old copy is now deleted.
- Changed: All copies are made again once after this update. This happens in the background the first time you play, and the new copies are used from the next launch.


# No Blurry Textures 1.3.1

- Improved: Taking a mod out and putting it back no longer means that its textures have to be prepared again. The prepared copies are now kept for 30 days after a mod was last seen, or until the disk space is needed.
- Improved: The stats file now covers blur and full video memory separately. Before, it could say that you did not need this mod while your graphics card was full.
- Improved: When your video memory was full for a minute or more, the stats file now suggests what can help in your case, such as restarting the game or closing other programs.


# No Blurry Textures 1.3.0

- New feature: The mod now also helps with performance. Older versions kept textures sharp by letting the game use more memory, which could fill up your graphics card and cause stutter. This version makes the textures of your other mods use less memory instead. Many mods have textures that the game can only load at full resolution, all the time. The mod makes copies of their asset bundles in which the game can load each texture at the resolution it needs. The copies are made in the background the first time you play, and used from the next launch. The original files are never changed.
- New feature: A chat message, visible only to you, tells you when the mod starts preparing textures (some stuttering is normal) and another when it is done (restart the game to use them).
- New feature: On Windows, when your video memory stays too full, a chat message suggests the next lower texture quality.
- New feature: Console command nbt. nbt status shows texture memory and progress, nbt mods lists the mods whose textures needed fixing, nbt textures lists the largest textures that cannot be streamed, nbt budget on/off compares with the game's own memory limit, nbt advice previews the texture quality message, and nbt cache clear makes all copies again.
- Improved: The texture memory limit now comes back down when the textures around you need less. Before, it only went up, so memory use could keep growing.
- Improved: Less stutter when your graphics card is nearly full. On Windows, the mod checks how much video memory is left and keeps textures that are no longer needed from filling it up.
- Improved: The stats file is now NoBlurryTextures_LastSession.log, next to the game's own logs, instead of LastSessionStats.log in the mod folder. It also shows the mod version, peak video memory, the mods whose textures were fixed, and which textures cannot be streamed.
- Fixed: The VRAM deficit in the stats file could be too high, because it was added up again after changing the game's options.


# No Blurry Textures 1.2.0.1

- Fixed: Harmless exception thrown by the constructor for dedicated servers


# No Blurry Textures 1.2.0.0

- Changed: Added a check to prevent the mod from running for dedicated servers (no reason to run this server-side)
- Improved: Various optimizations and improvements for robustness.
- Improved: LastSessionStats.log improvements:
- Improved: Added a Session Duration entry for quick reference.
- Improved: Added a separate entry for lowest-mode average FPS during the last hour of gameplay, to have a measure of how much performance degraded over time.
- Improved: Other minor improvements.


# No Blurry Textures 1.1.0.0

- New feature: Efficient (inexpensive) profiling and logging to help users find out how much of a VRAM deficit they have (if any) as well as their average FPS per session. The log file (LastSessionStats.log) is created in the mod's folder upon closing the game and, as the name suggests, it's not incremental.
- Improved: Minor optimizations.


# No Blurry Textures 1.0.1.1

- Improved: Budget updates automatically roughly every 2 seconds


# No Blurry Textures 1.0.1.0

- Improved: Switched to a transpiler for compatibility.
- New feature: Non-nuclear option.


# No Blurry Textures 1.0.0.0

- New feature: Initial release
