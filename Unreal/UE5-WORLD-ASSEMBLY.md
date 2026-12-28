# BAKUGAN UE5 — World assembly plan

## Source assets (Git LFS)
- Toronto city: `SourceAssets/World/downtown_toronto_yonge_and_dundas.glb`
- Pine forest: `SourceAssets/World/pine_forest_at_sunset.glb`

The asset export workflow verifies the original LFS byte sizes and SHA-256 hashes, then packages the GLBs. A successful ZIP export does not mean the assets have already been imported into an Unreal level.

## Intended single continuous world
1. Use the Toronto GLB as the central urban district.
2. Use the pine-forest GLB as the surrounding environment, not as a separate selectable map.
3. Build a broad transition belt between the city edge and forest: parks, tree lines, roads and terrain blending. Avoid visible hard borders or a sudden scene seam.
4. Keep the player spawn on a verified open street/plaza, not inside building collision.
5. Add invisible world bounds only beyond the playable forest perimeter. Do not put collision walls between the city and forest.
6. Place the companion Bakugan close to the player at a small scale; use a skeletal/looping flight animation and a gentle follow offset. Do not use a static oversized mesh.

## Import and level assembly (Unreal Editor required)
1. Enable the GLTFImporter plugin and restart the editor.
2. Import both GLBs into Content/World/Toronto and Content/World/Forest.
3. Inspect each asset's scale, pivot, materials and collision. Do not assume the two source files share a coordinate system.
4. Create a persistent level with Toronto as the central sublevel/World Partition region and the forest arranged around its perimeter.
5. Align ground elevations and road edges; create transition terrain/foliage where the source meshes do not meet.
6. Rebuild collision using simplified collision where possible. Large city meshes should not use complex-as-simple collision everywhere.
7. Set a safe player start in an open plaza and test walking around every building edge.
8. Test on the target Android device before raising texture, shadow or foliage settings.

## Mobile performance targets
- Landscape orientation.
- Start with scalable settings: mobile-friendly shadows, limited dynamic lights, LODs and foliage culling.
- Stream large world sections rather than loading every high-resolution asset at once.
- Profile frame time and memory on device; do not claim a stable FPS until measured.

## Current limitations
- The repository contains the source GLBs as Git LFS references.
- The export workflow is responsible for downloading and verifying the binary assets.
- This branch is a UE5 starter project, not yet a fully assembled playable world.
- Importing GLBs, creating the transition terrain, validating collisions, multiplayer synchronization and producing an Android APK still require an Unreal Engine build/editor environment and device testing.
