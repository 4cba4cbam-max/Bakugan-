using UnrealBuildTool;
using System.Collections.Generic;

public class BAKUGAN_UE5Target : TargetRules
{
    public BAKUGAN_UE5Target(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_5;
        ExtraModuleNames.Add("BAKUGAN_UE5");
    }
}