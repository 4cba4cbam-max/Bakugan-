# BAKUGAN — Unity 6 World Project

This is a separate Unity project scaffold. It does not replace or delete the existing React/Three.js game.

## Intended world
- Toronto downtown is the central playable city.
- The forest surrounds Toronto on every side as one continuous world, not as a separate realm.
- The city and forest remain separate source assets so they can be positioned and optimized independently.

## Required source assets
Both original GLB files have now been restored to `Assets/StreamingAssets/World/` and are tracked through Git LFS:
- `downtown_toronto_yonge_and_dundas.glb` — original Toronto city (about 212.3 MB).
- `pine_forest_at_sunset.glb` — surrounding forest (about 148.5 MB).

Keep both real assets. Do not replace Toronto with a different city or a placeholder. Make sure Git LFS is installed and downloads both LFS objects when cloning.

## Open in Unity
1. Install Unity 6 with Android Build Support (Android SDK & NDK and OpenJDK).
2. In Unity Hub choose **Add project from disk** and select this `UnityBAKUGAN` folder.
3. Allow Package Manager to resolve URP and glTFast.
4. Use the automatic scene setup below to create the scene and bootstrap object.


## Automatic scene setup
After Unity finishes importing packages:
1. Open the project and wait for Package Manager to finish.
2. Select **BAKUGAN → World → Create Toronto + Forest Scene**.
3. The editor tool creates `Assets/Scenes/TorontoForest.unity`, adds the world loader, a camera and a directional sun, sets landscape orientation, and adds the scene to Build Settings.
4. Use **BAKUGAN → World → Check Required GLB Assets** to check the two source files.

The two source files are already committed in that folder. The repository also contains `city_light_baked_8k.glb`, a separate asset that is **not used as a substitute for Toronto**.

## Android target
Use URP (not HDRP), landscape orientation, and Android ARM64. The project is still a starting Unity project, not a tested APK. Unity Editor import, scene playback, Android build and device testing remain to be performed.

## Multiplayer
The existing Railway WebSocket server and Firebase authentication are not migrated by this scaffold. They can be integrated after the Unity world loads reliably.
