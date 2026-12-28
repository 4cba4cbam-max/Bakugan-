#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BAKUGANCompanion.generated.h"

class UStaticMeshComponent;

/**
 * Lightweight replicated flying companion. Assign the Bakugan mesh in a Blueprint
 * derived from this class; movement is authoritative and replicated to other players.
 */
UCLASS()
class BAKUGAN_UE5_API ABAKUGANCompanion : public AActor
{
    GENERATED_BODY()

public:
    ABAKUGANCompanion();

    virtual void Tick(float DeltaSeconds) override;

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Companion")
    TObjectPtr<UStaticMeshComponent> CompanionMesh;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Companion|Flight", meta=(ClampMin="0.01"))
    float VisualScale = 0.22f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Companion|Flight")
    float FollowDistance = 125.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Companion|Flight")
    float SideOffset = 48.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Companion|Flight")
    float HoverHeight = 155.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Companion|Flight", meta=(ClampMin="0.1"))
    float FollowSpeed = 5.5f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Companion|Flight")
    float BobAmplitude = 9.0f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Companion|Flight")
    float BobFrequency = 1.8f;

protected:
    virtual void BeginPlay() override;
};
