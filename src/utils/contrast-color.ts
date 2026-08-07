const DARK_TEXT = "#101511";
const LIGHT_TEXT = "#f7faf7";

export function contrastColor(background: string | null | undefined): string {
  if (!background) return LIGHT_TEXT;
  const normalized = background.trim().replace(/^#/u, "");
  const hex = normalized.length === 3
    ? normalized.split("").map((character) => `${character}${character}`).join("")
    : normalized;
  if (!/^[0-9a-f]{6}$/iu.test(hex)) return LIGHT_TEXT;

  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.179 ? DARK_TEXT : LIGHT_TEXT;
}
