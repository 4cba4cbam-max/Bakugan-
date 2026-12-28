#include "BAKUGANCompanion.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/Pawn.h"

ABAKUGANCompanion::ABAKUGANCompanion()
{
    PrimaryActorTick.bCanEverTick = true;
    bReplicates = true;
    SetReplicateMovement(true);

    CompanionMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("CompanionMesh"));
    SetRootComponent(CompanionMesh);
    CompanionMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    CompanionMesh->SetGenerateOverlapEvents(false);
    CompanionMesh->SetRelativeScale3D(FVector(VisualScale));
}

void ABAKUGANCompanion::BeginPlay()
{
    Super::BeginPlay();
    CompanionMesh->SetRelativeScale3D(FVector(VisualScale));
}

void ABAKUGANCompanion::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    // The server owns the companion transform; clients receive smooth replicated movement.
    if (!HasAuthority())
        return;

    APawn* FollowTarget = Cast<APawn>(GetOwner());
    if (!IsValid(FollowTarget))
        return;

    const FVector Forward = FollowTarget->GetActorForwardVector();
    const FVector Right = FollowTarget->GetActorRightVector();
    const float Bob = FMath::Sin(GetWorld()->GetTimeSeconds() * BobFrequency) * BobAmplitude;

    const FVector DesiredLocation =
        FollowTarget->GetActorLocation()
        - Forward * FollowDistance
        + Right * SideOffset
        + FVector(0.0f, 0.0f, HoverHeight + Bob);

    SetActorLocation(FMath::VInterpTo(GetActorLocation(), DesiredLocation, DeltaSeconds, FollowSpeed));

    const FVector FaceDirection = FollowTarget->GetVelocity().GetSafeNormal2D();
    if (!FaceDirection.IsNearlyZero())
    {
        const FRotator DesiredRotation = FaceDirection.Rotation();
        SetActorRotation(FMath::RInterpTo(GetActorRotation(), DesiredRotation, DeltaSeconds, 4.0f));
    }
}
