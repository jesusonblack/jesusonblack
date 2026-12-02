import type { Theme } from "../types.js";

export interface Palette {
  background: string;
  text: string;
  label: string;
}

export const PALETTES: Record<Theme, Palette> = {
  dark: { background: "#000000", text: "#ffffff", label: "#8c8c8c" },
  light: { background: "#ffffff", text: "#000000", label: "#808080" },
};
