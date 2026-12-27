import { readySound, scheduleNotes, type Note } from './retroSound.ts'

// Our own "level complete" fanfare (about 3 s): two quick runs up, a drum-roll-like
// climb and a big last chord with sparkles on top.
const LEAD = 0.09
const HARMONY = 0.045
const BASS = 0.16
const SPARKLE = 0.035

const lead = (frequency: number, start: number, length: number): Note => ({ frequency, start, length, volume: LEAD })
const harmony = (frequency: number, start: number, length: number): Note => ({ frequency, start, length, volume: HARMONY })
const bass = (frequency: number, start: number, length: number): Note => ({ frequency, start, length, volume: BASS, wave: 'triangle' })

export const VICTORY_NOTES: Note[] = [
  // C major run
  lead(523, 0, 0.08), lead(659, 0.08, 0.08), lead(784, 0.16, 0.08), lead(1047, 0.24, 0.18),
  bass(131, 0, 0.4),
  // F major run
  lead(698, 0.44, 0.08), lead(880, 0.52, 0.08), lead(1047, 0.6, 0.08), lead(1397, 0.68, 0.18),
  bass(175, 0.44, 0.4),
  // Climb: ta-ta-ta-ta
  lead(784, 0.9, 0.11), lead(784, 1.02, 0.11), lead(880, 1.14, 0.11), lead(988, 1.26, 0.11),
  harmony(587, 0.9, 0.11), harmony(587, 1.02, 0.11), harmony(698, 1.14, 0.11), harmony(784, 1.26, 0.11),
  bass(196, 0.9, 0.22), bass(196, 1.14, 0.22),
  // Taa! The last chord rings out
  lead(1047, 1.4, 1.5), harmony(659, 1.4, 1.5), harmony(784, 1.4, 1.5), harmony(1319, 1.4, 1.5),
  bass(131, 1.4, 1.6),
  // Sparkles
  ...[1568, 2093, 2637, 3136, 2637, 3136, 4186].map((frequency, i): Note => ({
    frequency, start: 1.6 + i * 0.1, length: i === 6 ? 0.8 : 0.16, volume: SPARKLE,
  })),
]

/**
 * Plays the fanfare once. The celebration can open without a tap (the app was just
 * started), and iOS then blocks sound: in that case it plays on the first tap instead.
 * Returns a function that stops waiting; a sound that has started plays to its end.
 */
export function startVictorySound() {
  let played = false
  const play = async () => {
    try {
      const ctx = await readySound()
      if (played) return
      played = true
      stopWaiting()
      scheduleNotes(ctx, VICTORY_NOTES)
    } catch {
      // The sound is only decoration.
    }
  }
  // A short pause lets the celebration appear first.
  const timer = setTimeout(play, 200)
  // Both are needed: iOS sends no click for a tap outside buttons.
  const stopWaiting = () => {
    clearTimeout(timer)
    window.removeEventListener('touchend', play, true)
    window.removeEventListener('click', play, true)
  }
  window.addEventListener('touchend', play, true)
  window.addEventListener('click', play, true)
  return stopWaiting
}
