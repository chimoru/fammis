import { readySound, scheduleNotes, type Note } from './retroSound.ts'

// Our own retro "coin" sound: two short steps up and a last note that rings out.
const VOLUME = 0.12
const NOTES: Note[] = [
  { frequency: 784, start: 0, length: 0.06, volume: VOLUME },
  { frequency: 1175, start: 0.06, length: 0.06, volume: VOLUME },
  { frequency: 1568, start: 0.12, length: 0.45, volume: VOLUME },
]

/** Plays the coin sound. Call it from a tap: iOS only allows sound after one. */
export async function playCoinSound() {
  try {
    scheduleNotes(await readySound(), NOTES)
  } catch {
    // The sound is only decoration: never let it get in the way of the task.
  }
}
