# BAKUGAN — Unreal Engine 5 migration

This is a separate UE5 starter project. The existing Three.js game remains untouched on main.

## Current starter
- UE5 C++ project descriptor and targets.
- Replicated first-person character foundation with yaw-only ground movement (looking up/down no longer tilts movement).
- Smooth movement tuning and jump.
- Replicated flying companion actor foundation: configurable small visual scale (default 0.22), smooth follow, hover bob, and server-authoritative transform replication.
- Windows editor target and Android target declaration.

## World assets located
The original Toronto GLB and surrounding forest GLB have been located in the repository's Git LFS history. See ASSET-SOURCES.md for exact source branch, paths, sizes, and import steps.

## Next implementation stages
1. Retrieve the verified world archive from the Actions run and import the original GLBs into UE5.
2. Build one continuous World Partition world: Toronto at the center, forest around it, with seamless terrain/vegetation transitions.
3. Inspect the source model bounds, pivots, materials, and collision before final scale and spawn placement.
4. Create a Blueprint child of `ABAKUGANCompanion`, assign the chosen Bakugan mesh, and spawn it with the player pawn as Owner; then add the model-specific flight animation.
5. Implement online sessions, player identity, chat, nearby challenge flow, and the battle map.
6. Add landscape Android UI, virtual joystick, touch look, jump/interact controls, then package and test on device.

## Important
The world asset archive was successfully generated as GitHub Actions artifact `BAKUGAN-UE5-World-Assets` (run 52406548161). The C++ companion base and movement correction are committed on `unreal-engine-5`. The starter is source scaffolding, not a completed playable game or APK. The UE editor and Android SDK/NDK toolchain are required to build and test it. The Toronto and forest assets are tracked in Git LFS on their source branch; this UE5 starter does not yet contain imported Unreal .uasset files.
