#if UNITY_EDITOR
using UnityEditor;

namespace Bakugan.UnityEditor
{
    /// <summary>
    /// Creates the starter scene automatically in editor and CI environments.
    /// The scene remains a normal saved Unity asset after its first creation.
    /// </summary>
    [InitializeOnLoad]
    public static class WorldSceneAutoCreator
    {
        static WorldSceneAutoCreator()
        {
            EditorApplication.delayCall += EnsureSceneExists;
        }

        private static void EnsureSceneExists()
        {
            const string scenePath = "Assets/Scenes/TorontoForest.unity";
            if (AssetDatabase.LoadAssetAtPath<SceneAsset>(scenePath) != null)
                return;

            BakuganWorldSetup.CreateTorontoForestScene();
        }
    }
}
#endif
