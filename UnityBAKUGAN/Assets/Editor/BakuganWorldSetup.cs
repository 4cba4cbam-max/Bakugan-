#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;
using Bakugan.UnityWorld;

namespace Bakugan.UnityEditor
{
    public static class BakuganWorldSetup
    {
        private const string SceneFolder = "Assets/Scenes";
        private const string ScenePath = SceneFolder + "/TorontoForest.unity";
        private const string WorldFolder = "Assets/StreamingAssets/World";

        [MenuItem("BAKUGAN/World/Create Toronto + Forest Scene")]
        public static void CreateTorontoForestScene()
        {
            if (!AssetDatabase.IsValidFolder(SceneFolder))
                AssetDatabase.CreateFolder("Assets", "Scenes");
            Directory.CreateDirectory(WorldFolder);
            AssetDatabase.Refresh();

            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var cameraObject = new GameObject("Main Camera");
            cameraObject.tag = "MainCamera";
            var camera = cameraObject.AddComponent<Camera>();
            camera.fieldOfView = 60f;
            camera.nearClipPlane = 0.1f;
            camera.farClipPlane = 5000f;
            cameraObject.transform.position = new Vector3(0f, 35f, -65f);
            cameraObject.transform.rotation = Quaternion.Euler(22f, 0f, 0f);
            cameraObject.AddComponent<AudioListener>();

            var lightObject = new GameObject("Sun");
            var sun = lightObject.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.intensity = 1.15f;
            lightObject.transform.rotation = Quaternion.Euler(42f, -30f, 0f);
            RenderSettings.sun = sun;
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Skybox;
            RenderSettings.ambientIntensity = 1f;

            var bootstrap = new GameObject("WorldBootstrap");
            bootstrap.AddComponent<TorontoForestWorld>();

            PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[]
            {
                new EditorBuildSettingsScene(ScenePath, true)
            };

            AssetDatabase.Refresh();
            Debug.Log("[BAKUGAN] TorontoForest scene created. Add the original Toronto and forest GLB files to Assets/StreamingAssets/World, then press Play.");
            ValidateWorldAssets();
        }

        [MenuItem("BAKUGAN/World/Check Required GLB Assets")]
        public static void ValidateWorldAssets()
        {
            string city = Path.Combine(WorldFolder, "downtown_toronto_yonge_and_dundas.glb");
            string forest = Path.Combine(WorldFolder, "pine_forest_at_sunset.glb");

            bool cityExists = File.Exists(city);
            bool forestExists = File.Exists(forest);

            Debug.Log($"[BAKUGAN] Toronto GLB: {(cityExists ? "FOUND" : "MISSING")} — {city}");
            Debug.Log($"[BAKUGAN] Forest GLB: {(forestExists ? "FOUND" : "MISSING")} — {forest}");

            if (!cityExists || !forestExists)
                Debug.LogWarning("[BAKUGAN] World cannot load fully until both real GLB assets are present. Do not replace Toronto with a placeholder.");
        }
    }
}
#endif
