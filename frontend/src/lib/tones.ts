/** Map tones: the darker the country, the more upcoming events it has. */
export const TONES = ["#ffffff", "#c5d3fb", "#97b0fa", "#5f85f7", "#2457f5", "#1338a8"] as const;

const LIMITS = [0, 2, 6, 15, 40];

export function toneIndex(events: number): number {
  const index = LIMITS.findIndex((limit) => events <= limit);
  return index === -1 ? TONES.length - 1 : index;
}

export function tone(events: number): string {
  return TONES[toneIndex(events)] ?? TONES[0];
}

export function labelColor(events: number): string {
  return toneIndex(events) >= 3 ? "#ffffff" : "#101828";
}
