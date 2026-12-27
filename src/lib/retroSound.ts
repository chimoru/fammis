// Plays short retro game sounds made in the browser, so that no audio files are needed.
export type Note = {
  frequency: number
  /** Seconds from the start of the sound. */
  start: number
  length: number
  volume: number
  wave?: OscillatorType
}

// One context for all sounds: a tap that allowed one of them allows the rest too.
let context: AudioContext | null = null

/**
 * Resolves once the browser allows sound. iOS only does so after a tap, so without
 * one this can stay pending until the next call that comes from a tap.
 */
export async function readySound() {
  context ??= new AudioContext()
  // iOS pauses the context when the app has been in the background.
  if (context.state !== 'running') await context.resume()
  return context
}

export function scheduleNotes(ctx: BaseAudioContext, notes: Note[]) {
  const now = ctx.currentTime
  for (const { frequency, start, length, volume, wave = 'square' } of notes) {
    const from = now + start
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = wave
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(volume, from)
    // Long notes ring out, short ones stay crisp.
    gain.gain.exponentialRampToValueAtTime(length > 0.1 ? 0.001 : volume * 0.7, from + length)
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start(from)
    oscillator.stop(from + length)
  }
}
