# BAKUGAN — Unreal Engine 5 migration

This is the separate UE5 project. The existing Three.js game remains untouched on `main`.

## Current starter
- UE5 C++ project descriptor and game/editor targets.
- Replicated first-person player foundation with yaw-only ground movement, smooth movement tuning, and jump.
- Android landscape orientation and the built-in mobile virtual joystick/touch interface.
- Replicated flying companion actor foundation: small configurable visual scale (default 0.22), smooth follow, hover bob, and server-authoritative transform replication.
- GameMode now creates one companion for each spawned player and avoids duplicate companions on respawn, when a companion Blueprint class is assigned.

## Required editor setup for the companion
1. Open the project in a compatible Unreal Engine 5 installation.
2. Create a Blueprint based on `ABAKUGANCompanion`.
3. Assign the chosen Bakugan Static Mesh to its `CompanionMesh` component; keep the small scale or tune it per model.
4. Create a Blueprint based on `ABAKUGANGameMode`, set its `CompanionClass` to the companion Blueprint, and select that GameMode Blueprint in Project Settings → Maps & Modes.
5. Add the required Bakugan skeletal/flight animation separately if the selected model is skeletal. The current companion base follows and hovers; it does not invent a model-specific animation.

## World assets located
The original Toronto GLB and surrounding forest GLB have been located in the repository's Git LFS history. See `ASSET-SOURCES.md` for exact source branch, paths, sizes, and import steps. The verified archive is available from GitHub Actions run [52406548161](https://github.com/4cba4cbam-max/Bakugan-/actions/runs/52406548161) as artifact `BAKUGAN-UE5-World-Assets`.

## World asset import
- The UE5 Android packaging workflow checks out the original `unity6-world-prototype` branch with Git LFS and stages both GLBs into `SourceAssets/World/`.
- The workflow then invokes `UnrealEditor-Cmd` and `ImportWorldAssets.py` to import the source GLBs into `/Game/World/Source/Toronto` and `/Game/World/Source/Forest` for inspection.
- The script deliberately does not guess scale, pivots, collision, or forest placement. Inspect imported bounds first, then assemble the continuous World Partition level with Toronto at the center and forest around the outskirts.

## Next implementation stages
1. Inspect imported city/forest bounds, pivots, materials, coordinate orientation, and collision; assemble a continuous level with safe spawn points.
2. Add the mobile landscape HUD: left movement stick, right touch-look, jump, interact, player list, and chat.
3. Implement online sessions, player identity, nearby challenge flow, and the separate battle map.
4. Optimize meshes, materials, lighting, LODs, foliage, and streaming for Android; then package and test on a real device.

## Build status and limitations
This repository currently contains source scaffolding, not a completed playable game or APK. The original GLB archive is verified. The automated import/package steps have been added but have not yet been run on a machine with Unreal Engine installed; no imported `.uasset` content or APK is verified yet. The current import script imports assets for inspection and does not yet assemble them into a playable city-and-forest level. Building requires a compatible Unreal Engine 5 installation and its configured Android SDK/NDK/JDK toolchain. `.github/workflows/ue5-android-package.yml` is prepared for a self-hosted Windows runner labelled `unreal-engine` and `android`, with `UE_ROOT` configured. Ordinary GitHub-hosted runners do not include Unreal Engine. A successful APK must be produced and tested before it can be called complete.
