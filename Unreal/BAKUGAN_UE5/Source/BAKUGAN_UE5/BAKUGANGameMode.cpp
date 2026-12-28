#include "BAKUGANGameMode.h"
#include "BAKUGANPlayerCharacter.h"
#include "BAKUGANCompanion.h"
#include "GameFramework/Controller.h"
#include "GameFramework/Pawn.h"
#include "Engine/World.h"
#include "EngineUtils.h"

ABAKUGANGameMode::ABAKUGANGameMode()
{
    DefaultPawnClass = ABAKUGANPlayerCharacter::StaticClass();
}

void ABAKUGANGameMode::RestartPlayer(AController* NewPlayer)
{
    Super::RestartPlayer(NewPlayer);

    if (!HasAuthority() || !IsValid(NewPlayer) || !CompanionClass)
        return;

    APawn* PlayerPawn = NewPlayer->GetPawn();
    if (!IsValid(PlayerPawn))
        return;

    // Avoid creating a second companion if this player respawns.
    for (TActorIterator<ABAKUGANCompanion> It(GetWorld()); It; ++It)
    {
        if (It->GetOwner() == PlayerPawn)
            return;
    }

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
