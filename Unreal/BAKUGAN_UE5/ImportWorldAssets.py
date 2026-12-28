# Run inside Unreal Editor's Python environment after the two original GLBs
# have been copied into BAKUGAN_UE5/SourceAssets/World/.
#
# This imports source assets for inspection. It intentionally does NOT guess
# world scale, pivot, placement, collision, or forest radius; those require
# inspecting the imported bounds before assembling the final level.

import os
import unreal

PROJECT_DIR = unreal.Paths.project_dir()
SOURCE_DIR = os.path.join(PROJECT_DIR, "SourceAssets", "World")

ASSETS = [
    ("downtown_toronto_yonge_and_dundas.glb", "/Game/World/Source/Toronto"),
    ("pine_forest_at_sunset.glb", "/Game/World/Source/Forest"),
]

def import_glb(filename, destination):
    source = os.path.join(SOURCE_DIR, filename)
    if not os.path.isfile(source):
        raise RuntimeError("Missing world source asset: " + source)

    size = os.path.getsize(source)
    if size < 1024 * 1024:
        raise RuntimeError("File is unexpectedly small; Git LFS may have returned a pointer: " + source)

    task = unreal.AssetImportTask()
    task.filename = source
    task.destination_path = destination
    task.automated = True
    task.replace_existing = True
    task.save = True

    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])

    imported = list(task.imported_object_paths)
    if not imported:
        raise RuntimeError(
            "No Unreal assets were imported from " + filename +
            ". Check that the project's glTF importer plugin is enabled."
        )

    unreal.log("BAKUGAN import complete: " + filename)
    unreal.log("Source bytes: " + str(size))
    for asset_path in imported:
        unreal.log("Imported asset: " + asset_path)

for filename, destination in ASSETS:
    import_glb(filename, destination)

unreal.log("BAKUGAN source import finished. Inspect mesh bounds and pivots before placing assets.")
