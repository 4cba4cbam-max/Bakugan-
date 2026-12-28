using System;
using System.IO;
using System.Threading.Tasks;
using GLTFast;
using UnityEngine;

namespace Bakugan.UnityWorld
{
    /// <summary>
    /// Loads Toronto as the central world and places repeated instances of the
    /// forest GLB around it. Tune the radii after inspecting the source models.
    /// </summary>
    public sealed class TorontoForestWorld : MonoBehaviour
    {
        [Header("Source GLB files in Assets/StreamingAssets/World")]
        [SerializeField] private string cityFile = "downtown_toronto_yonge_and_dundas.glb";
        [SerializeField] private string forestFile = "pine_forest_at_sunset.glb";

        [Header("World layout")]
        [SerializeField, Min(0.001f)] private float cityScale = 1f;
        [SerializeField, Min(0.001f)] private float forestScale = 1f;
        [SerializeField, Min(1)] private int forestSegments = 8;
        [SerializeField, Min(1f)] private float forestRingRadius = 900f;
        [SerializeField] private float forestHeightOffset = 0f;

        [Header("Scene roots")]
        [SerializeField] private Transform cityRoot;
        [SerializeField] private Transform forestRoot;

        private async void Start()
        {
            if (cityRoot == null) cityRoot = new GameObject("Toronto_City").transform;
            if (forestRoot == null) forestRoot = new GameObject("Forest_Ring_Around_Toronto").transform;

            cityRoot.localScale = Vector3.one * cityScale;
            forestRoot.localScale = Vector3.one * forestScale;

            try
            {
                await LoadCityAsync();
                await LoadForestRingAsync();
            }
            catch (Exception exception)
            {
                Debug.LogError($"[BAKUGAN Unity] World asset loading failed: {exception}");
            }
        }

        private async Task LoadCityAsync()
        {
            string path = Path.Combine(Application.streamingAssetsPath, "World", cityFile);
            if (!File.Exists(path))
            {
                Debug.LogError($"[BAKUGAN Unity] Toronto asset not found: {path}. Restore the original Toronto GLB before testing.");
                return;
            }

            var importer = new GltfImport();
            bool loaded = await importer.Load(ToLoadUri(path));
            if (!loaded)
            {
                Debug.LogError("[BAKUGAN Unity] Could not parse the Toronto GLB.");
                return;
            }

            bool instantiated = await importer.InstantiateMainSceneAsync(cityRoot);
            if (!instantiated) Debug.LogError("[BAKUGAN Unity] Could not instantiate Toronto scene.");
        }

        private async Task LoadForestRingAsync()
        {
            string path = Path.Combine(Application.streamingAssetsPath, "World", forestFile);
            if (!File.Exists(path))
            {
                Debug.LogError($"[BAKUGAN Unity] Forest asset not found: {path}");
                return;
            }

            var importer = new GltfImport();
            bool loaded = await importer.Load(ToLoadUri(path));
            if (!loaded)
            {
                Debug.LogError("[BAKUGAN Unity] Could not parse the forest GLB.");
                return;
            }

            for (int i = 0; i < forestSegments; i++)
            {
                float angle = (Mathf.PI * 2f * i) / forestSegments;
                var segment = new GameObject($"Forest_Surrounding_{i + 1}").transform;
                segment.SetParent(forestRoot, false);
                segment.localPosition = new Vector3(
                    Mathf.Cos(angle) * forestRingRadius,
                    forestHeightOffset,
                    Mathf.Sin(angle) * forestRingRadius
                );
                segment.localRotation = Quaternion.Euler(0f, -angle * Mathf.Rad2Deg, 0f);

                bool instantiated = await importer.InstantiateMainSceneAsync(segment);
                if (!instantiated)
                    Debug.LogWarning($"[BAKUGAN Unity] Forest segment {i + 1} could not be instantiated.");
            }
        }

        private static string ToLoadUri(string path)
        {
            // glTFast accepts a URI for both desktop and Android StreamingAssets.
            return path.Contains("://") ? path : new Uri(path).AbsoluteUri;
        }
    }
}
