import { QuestDef, RealmDefinition, WorldId } from '../../types/game';
import { LOBBY_QUESTS, LOBBY_REALM } from './lobbyWorld';

// Legacy world IDs resolve to the single forest test world for save/network compatibility.
// Toronto and the old hidden-world destination have been retired.
export const REALMS: Record<WorldId, RealmDefinition> = {
  lobby: LOBBY_REALM,
  hidden: LOBBY_REALM,
  wind: LOBBY_REALM,
  shadow: LOBBY_REALM,
  fire: LOBBY_REALM,
  light: LOBBY_REALM,
  earth: LOBBY_REALM,
};
export const ALL_QUESTS: QuestDef[] = [...LOBBY_QUESTS];
export const QUEST_MAP: Record<string, QuestDef> = Object.fromEntries(
  ALL_QUESTS.map((q) => [q.id, q])
);
