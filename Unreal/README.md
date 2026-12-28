# BAKUGAN — Unreal Engine 5 migration

This is a separate UE5 starter project. The existing Three.js game remains untouched on main.

## Current starter
- UE5 C++ project descriptor and targets.
- Replicated first-person character foundation.
- Smooth movement tuning and jump.
- Windows editor target and Android target declaration.

## World assets located
The original Toronto GLB and surrounding forest GLB have been located in the repository's Git LFS history. See ASSET-SOURCES.md for exact source branch, paths, sizes, and import steps.

## Next implementation stages
1. Retrieve the original GLBs with Git LFS and import them into UE5.
2. Build one continuous World Partition world: Toronto at the center, forest around it, with seamless terrain/vegetation transitions.
3. Inspect the source model bounds, pivots, materials, and collision before final scale and spawn placement.
4. Add a replicated Bakugan companion with a small configurable world-space scale and synchronized animation.
5. Implement online sessions, player identity, chat, nearby challenge flow, and the battle map.
6. Add landscape Android UI, virtual joystick, touch look, jump/interact controls, then package and test on device.

## Important
The starter is source scaffolding, not a completed playable game or APK. The UE editor and Android SDK/NDK toolchain are required to build and test it. The Toronto and forest assets are tracked in Git LFS on their source branch; this UE5 starter does not yet contain imported Unreal .uasset files.
