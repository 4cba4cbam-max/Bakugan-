import { QuestDef, RealmDefinition, WorldId } from '../../types/game';
import { LOBBY_QUESTS, LOBBY_REALM } from './lobbyWorld';

// Legacy IDs resolve to the city for old saves and network compatibility.
// No separate realms or portal destinations are loaded.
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
