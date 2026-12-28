# BAKUGAN — Unreal Engine 5 migration

This is a **separate UE5 starter project**. The existing Three.js game remains untouched on `main`.

## Current starter
- UE5 C++ project descriptor and targets.
- Replicated first-person character foundation.
- Smooth movement tuning and jump.
- Windows editor target and Android target declaration.

## Next implementation stages
1. Open `Unreal/BAKUGAN_UE5/BAKUGAN_UE5.uproject` with the installed Unreal Engine 5 version and generate IDE project files.
2. Add the Toronto city and surrounding forest as one World Partition world; stream cells seamlessly and avoid a visible region boundary.
3. Import existing GLB assets through Blender or another FBX/glTF conversion workflow, preserving skeletons, materials, and animation where possible.
4. Add a replicated Bakugan companion with a small configurable world-space scale and animation state replication.
5. Implement online sessions, player identity, chat, nearby challenge flow, and the battle map.
6. Add landscape Android UI, virtual joystick, touch look, jump/interact controls, then package and test on device.

## Important
The starter is source scaffolding, **not a completed playable game or APK**. The UE editor and Android SDK/NDK toolchain are required to build and test it. Large city/forest assets and licensed character models are not copied into this starter automatically.
