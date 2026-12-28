#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "BAKUGANGameMode.generated.h"

class ABAKUGANCompanion;
class AController;

UCLASS()
class BAKUGAN_UE5_API ABAKUGANGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    ABAKUGANGameMode();

    virtual void RestartPlayer(AController* NewPlayer) override;

protected:
    // Assign a Blueprint child of ABAKUGANCompanion with the selected Bakugan mesh.
    UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category="BAKUGAN|Companion")
    TSubclassOf<ABAKUGANCompanion> CompanionClass;
};
