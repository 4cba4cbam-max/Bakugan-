# BAKUGAN — Unity 6 World Project

This is a separate Unity project scaffold. It does not replace or delete the existing React/Three.js game.

## Intended world
- Toronto downtown is the central playable city.
- The forest surrounds Toronto on every side as one continuous world, not as a separate realm.
- The city and forest remain separate source assets so they can be positioned and optimized independently.

## Required source assets
Copy the original files into `Assets/StreamingAssets/World/`:
- `downtown_toronto_yonge_and_dundas.glb` — Toronto city (currently missing from the GitHub repository; recover the original before building).
- `pine_forest_at_sunset.glb` — surrounding forest (the existing repository copy is Git LFS tracked).

Do not replace the missing Toronto asset with a different city or a placeholder.

## Open in Unity
1. Install Unity 6 with Android Build Support (Android SDK & NDK and OpenJDK).
2. In Unity Hub choose **Add project from disk** and select this `UnityBAKUGAN` folder.
3. Allow Package Manager to resolve URP and glTFast.
4. Create a scene named `TorontoForest` under `Assets/Scenes`.
5. Add an empty GameObject named `WorldBootstrap` and attach `Assets/Scripts/TorontoForestWorld.cs`.
6. Assign the Toronto and forest GLB filenames in the Inspector if they differ from the defaults.
7. Tune city scale, forest scale, and forest ring radius after checking the actual imported model dimensions.


## Automatic scene setup
After Unity finishes importing packages:
1. Open the project and wait for Package Manager to finish.
2. Select **BAKUGAN → World → Create Toronto + Forest Scene**.
3. The editor tool creates `Assets/Scenes/TorontoForest.unity`, adds the world loader, a camera and a directional sun, sets landscape orientation, and adds the scene to Build Settings.
4. Use **BAKUGAN → World → Check Required GLB Assets** to check the two source files.

Place the original files here (the folder may need to be created):
- `Assets/StreamingAssets/World/downtown_toronto_yonge_and_dundas.glb`
- `Assets/StreamingAssets/World/pine_forest_at_sunset.glb`

The repository also contains `city_light_baked_8k.glb`, but it is a separate 16.85 MB LFS asset and is **not confirmed to be the Toronto Yonge & Dundas model**. It is intentionally not substituted for Toronto.

## Android target
Use URP (not HDRP), landscape orientation, and Android ARM64. The project is a starting Unity project; it is not yet a tested APK. The original city GLB must be restored and the scene tested on the target phone before an APK can be called complete.

## Multiplayer
The existing Railway WebSocket server and Firebase authentication are not migrated by this scaffold. They can be integrated after the Unity world loads reliably.
