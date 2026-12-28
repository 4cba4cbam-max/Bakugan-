#include "BAKUGANGameMode.h"
#include "BAKUGANPlayerCharacter.h"

ABAKUGANGameMode::ABAKUGANGameMode()
{
    DefaultPawnClass = ABAKUGANPlayerCharacter::StaticClass();
}