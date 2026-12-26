export type Pass = { name: string; text: string };

const SENTENCE =
  /^(?:the\s+)?((?:[\p{L}\d-]+\s+){1,3}(?:pass|ticket|badge))\s+(?:provides? access to|gives? access to|grants? access to|includes?|provides?|covers?)\s+(.+?)\.?$/iu;

/** "The Standard Pass includes…. The Premium Pass includes…." as cards; empty when the text is written another way. */
export function readPasses(text: string | null): Pass[] {
  const sentences = text?.split(/(?<=\.)\s+(?=\p{Lu})/u) ?? [];
  const passes = sentences.map((sentence) => {
    const [, name, rest] = SENTENCE.exec(sentence.trim()) ?? [];
    return name && rest ? { name, text: rest[0]!.toUpperCase() + rest.slice(1) } : null;
  });
  // One pass alone, or a sentence we do not understand: better show the text as it is.
  if (passes.length < 2 || passes.some((p) => !p)) return [];
  return passes as Pass[];
}
