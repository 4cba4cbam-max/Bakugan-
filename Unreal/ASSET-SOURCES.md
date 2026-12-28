# BAKUGAN UE5 — World asset sources

The source assets are already stored in the repository's Git LFS history. Do not replace them with low-quality placeholders.

| Role | Source branch | Repository path | Original size |
|---|---|---|---:|
| Main city — Toronto Yonge-Dundas | unity6-world-prototype | UnityBAKUGAN/Assets/StreamingAssets/World/downtown_toronto_yonge_and_dundas.glb | 212,323,396 bytes |
| Surrounding forest | unity6-world-prototype | UnityBAKUGAN/Assets/StreamingAssets/World/pine_forest_at_sunset.glb | Git LFS object; same source also exists on main |
| Additional city reference | main | public/models/world/city_light_baked_8k.glb | 16,851,668 bytes |

## Verified Toronto LFS object
- SHA-256: 206a33431932185ae7b8337264daf8c47959348157ff856afd874bd5c44044a9
- Size: 212,323,396 bytes

## Verified forest LFS object (main)
- SHA-256: df3bc4356567a347282ce6e3579bc1b69bc358711c7691781c931d64a8846f52
- Size: 148,503,796 bytes

## Get the original assets
Use Git LFS and check out the unity6-world-prototype branch to retrieve the Toronto and forest files. Copy the original GLBs into Unreal/BAKUGAN_UE5/SourceAssets/World/.

Expected filenames:
- downtown_toronto_yonge_and_dundas.glb
- pine_forest_at_sunset.glb

The GitHub web file view may show only a short LFS pointer. That is not the 3D model itself.

## UE5 import plan
1. Enable the UE5 glTF importer plugin in the editor.
2. Import the Toronto GLB into Content/World/Toronto.
3. Import the forest GLB into Content/World/Forest.
4. Build one continuous world: Toronto remains central; forest surrounds its outskirts with terrain/vegetation transitions and no visible ring seam.
5. Inspect model bounds and coordinate orientation before setting scale, collision, foliage density, or spawn locations. Do not assume the source model's units or pivot.
6. For mobile, use World Partition / level streaming, conventional LODs, and instanced foliage for broad Android compatibility.

This manifest records source locations and verified LFS metadata. It does not claim that the GLBs have already been imported or tested in Unreal.
