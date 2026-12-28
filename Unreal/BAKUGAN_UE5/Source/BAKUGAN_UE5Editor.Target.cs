using UnrealBuildTool;
using System.Collections.Generic;

public class BAKUGAN_UE5EditorTarget : TargetRules
{
    public BAKUGAN_UE5EditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_5;
        ExtraModuleNames.Add("BAKUGAN_UE5");
    }
}