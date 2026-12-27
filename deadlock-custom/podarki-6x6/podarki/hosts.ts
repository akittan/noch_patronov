/**
 * hostSteamIds are the Steam accounts (SteamID64) that may use the host's
 * commands. While it is empty, the mod's developers may; under `modlock play`
 * that is every local player, so fill it in before guests join.
 */
export const hostSteamIds: readonly string[] = []
