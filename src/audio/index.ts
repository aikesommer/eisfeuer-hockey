// Ton-Schnittstelle zwischen Spielrahmen (src/game) und Ton-Paket (src/audio).
// Die Schnittstelle GameAudio ist festgelegt; die Umsetzung ersetzt das Ton-Paket.
import type { MatchState } from '../shared/types';

export interface GameAudio {
  /** Beim ersten Tippen aufrufen: erzeugt bzw. startet den AudioContext und berechnet die Klaenge. */
  unlock(): Promise<void>;
  /** Nach jedem Simulationsschritt aufrufen (liest state.events, Puck und Spieler). */
  onTick(state: MatchState): void;
  /** In jedem Bild aufrufen; excitement 0..1 steuert den Publikumsteppich. */
  frame(dt: number, excitement: number): void;
  setMuted(muted: boolean): void;
  /** 0..1 */
  setVolume(volume: number): void;
  /** Klaenge der Oberflaeche */
  ui(kind: 'tap' | 'start' | 'back'): void;
  dispose(): void;
}

export function createAudio(): GameAudio {
  return {
    async unlock() {},
    onTick() {},
    frame() {},
    setMuted() {},
    setVolume() {},
    ui() {},
    dispose() {},
  };
}
