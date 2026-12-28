#include "BAKUGANGameMode.h"
#include "BAKUGANPlayerCharacter.h"
#include "BAKUGANCompanion.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/Pawn.h"
#include "Engine/World.h"

ABAKUGANGameMode::ABAKUGANGameMode()
{
    DefaultPawnClass = ABAKUGANPlayerCharacter::StaticClass();
}

void ABAKUGANGameMode::PostLogin(APlayerController* NewPlayer)
{
    Super::PostLogin(NewPlayer);

    if (!HasAuthority() || !IsValid(NewPlayer) || !CompanionClass)
        return;

    APawn* PlayerPawn = NewPlayer->GetPawn();
    if (!IsValid(PlayerPawn))
        return;

    FActorSpawnParameters SpawnParams;
    SpawnParams.Owner = PlayerPawn;
    SpawnParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    const FVector InitialLocation = PlayerPawn->GetActorLocation()
        - PlayerPawn->GetActorForwardVector() * 125.0f
        + FVector(0.0f, 0.0f, 155.0f);

    GetWorld()->SpawnActor<ABAKUGANCompanion>(
        CompanionClass,
        InitialLocation,
        PlayerPawn->GetActorRotation(),
        SpawnParams
    );
}
