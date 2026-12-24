/** Map tones: the darker the country, the more upcoming events it has. */
export const TONES = ["#ffffff", "#cdd2d0", "#9ca3a0", "#666c6a", "#363a39", "#0a0a0a"] as const;

const LIMITS = [0, 2, 6, 15, 40];

export function toneIndex(events: number): number {
  const index = LIMITS.findIndex((limit) => events <= limit);
  return index === -1 ? TONES.length - 1 : index;
}

export function tone(events: number): string {
  return TONES[toneIndex(events)] ?? TONES[0];
}

export function labelColor(events: number): string {
  return toneIndex(events) >= 3 ? "#ffffff" : "#0a0a0a";
}
