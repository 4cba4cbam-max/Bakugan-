#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "BAKUGANPlayerCharacter.generated.h"

class UCameraComponent;

UCLASS()
class BAKUGAN_UE5_API ABAKUGANPlayerCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    ABAKUGANPlayerCharacter();

protected:
    virtual void BeginPlay() override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

    void MoveForward(float Value);
    void MoveRight(float Value);
    void Turn(float Value);
    void LookUp(float Value);

    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category="Camera")
    TObjectPtr<UCameraComponent> FirstPersonCamera;
};