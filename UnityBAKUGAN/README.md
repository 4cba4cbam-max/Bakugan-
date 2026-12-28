# BAKUGAN — Unity 6 World Project

This is a separate Unity project scaffold. It does not replace or delete the existing React/Three.js game.

## Intended world
- Toronto downtown is the central playable city.
- The forest surrounds Toronto on every side as one continuous world, not as a separate realm.
- The city and forest remain separate source assets so they can be positioned and optimized independently.

## Required source assets
The Git LFS pointer files are present in `Assets/StreamingAssets/World/`:
- `downtown_toronto_yonge_and_dundas.glb` — original Toronto city (expected payload about 212.3 MB).
- `pine_forest_at_sunset.glb` — surrounding forest (expected payload about 148.5 MB).

Important: a Git LFS pointer is not the model itself. The Android workflow downloads LFS objects and checks that both full binary files are present before starting Unity. If either object is unavailable from LFS storage, the workflow stops instead of packaging a broken world.

## Unity project
- Editor: Unity 6.0 LTS `6000.0.87f1`.
- Render pipeline: URP, not HDRP.
- glTF importer: glTFast.
- Android target: landscape, ARM64-ready settings to be completed during device optimization.

The Editor setup creates `Assets/Scenes/TorontoForest.unity` automatically when the project opens. It adds a camera, directional sun and the Toronto/forest world loader. You can also use **BAKUGAN → World → Create Toronto + Forest Scene** and **BAKUGAN → World → Check Required GLB Assets** from the Unity menu.

## Cloud Android build
The workflow is `.github/workflows/unity-android.yml`. It runs on pushes to `unity6-world-prototype` that change `UnityBAKUGAN/**`, or manually from the GitHub Actions tab. The output is uploaded as the `BAKUGAN-Unity-Android-APK` artifact.

A Unity Personal license is required for the cloud build. Add these GitHub Actions repository secrets:
- `UNITY_LICENSE` — contents of the activated Unity Personal `.ulf` license file.
- `UNITY_EMAIL` — Unity account email.
- `UNITY_PASSWORD` — Unity account password.

Never put these values in source code, issues, or chat. GameCI's activation instructions: https://game.ci/docs/github/activation/

## Current scope and limitations
This is a world-loading prototype, not a finished playable game. It still needs successful Unity import/compile, GLB validation, scene playback, Android build and phone testing. Player controls, character, Bakugan behavior, Firebase login and multiplayer are not yet integrated. The existing Railway server has not been migrated.
