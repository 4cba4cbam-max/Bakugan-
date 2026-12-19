import { QuestDef, RealmDefinition, WorldId } from '../../types/game';
import { ELEMENTAL_QUESTS, ELEMENTAL_REALMS } from './elementalWorlds';
import { LOBBY_QUESTS, LOBBY_REALM } from './lobbyWorld';
import { HIDDEN_REALM } from './hiddenWorld';

export const REALMS: Record<WorldId, RealmDefinition> = {
  lobby: LOBBY_REALM,
  hidden: HIDDEN_REALM,
  ...ELEMENTAL_REALMS,
};

export const ALL_QUESTS: QuestDef[] = [
  ...LOBBY_QUESTS,
  ...ELEMENTAL_QUESTS,
];

export const QUEST_MAP: Record<string, QuestDef> = Object.fromEntries(
  ALL_QUESTS.map((q) => [q.id, q])
);
