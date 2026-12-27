// files finds the folder where the mod keeps its files. Modlock keeps it under
// the roaming app data, but a server started from the Claude app has its own
// copy of that folder, so the one the mod wrote to last is taken.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const inside = ['modlock', 'files', 'proklyatye-podarki']

function candidates() {
  if (process.env.MOD_FILES) return [process.env.MOD_FILES]
  const usual = join(
    process.env.APPDATA ?? join(homedir(), '.config'),
    ...inside,
  )
  const packages = join(process.env.LOCALAPPDATA ?? homedir(), 'Packages')
  let apps = []
  try {
    apps = readdirSync(packages).filter((name) => name.startsWith('Claude_'))
  } catch {
    // Without that folder there is only the usual place.
  }
  return [
    usual,
    ...apps.map((app) =>
      join(packages, app, 'LocalCache', 'Roaming', ...inside),
    ),
  ]
}

function writtenAt(path) {
  try {
    return statSync(path).mtimeMs
  } catch {
    return 0
  }
}

/** modFile is the path of one of the mod's files. */
export function modFile(name) {
  const newest = (folder) =>
    Math.max(
      ...['match.txt', 'pult-state.json'].map((each) =>
        writtenAt(join(folder, each)),
      ),
    )
  const [folder] = candidates().sort((a, b) => newest(b) - newest(a))
  return join(folder, name)
}

/** readFresh reads one of the mod's files unless it is older than seconds. */
export function readFresh(name, seconds) {
  try {
    const path = modFile(name)
    if (Date.now() - statSync(path).mtimeMs > seconds * 1000) return undefined
    return readFileSync(path, 'utf8')
  } catch {
    return undefined
  }
}
