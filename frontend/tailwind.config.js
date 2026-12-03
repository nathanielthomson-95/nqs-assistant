/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        /* Ink-on-paper, inverted at night. The palette is deliberately
           narrow: two neutrals, one accent for primary action, two
           semantic colours for the confidence bands. */
        ink: {
          50: "#f7f6f3",
          100: "#eceae3",
          200: "#d6d1c4",
          300: "#b5ad98",
          400: "#8c836e",
          500: "#6b6451",
          600: "#4f4a3c",
          700: "#39352b",
          800: "#23211a",
          900: "#13120e",
        },
        gum: {
          /* The accent: a muted green-ochre that earns attention without
             shouting. Used for primary action only. */
          400: "#b7a85b",
          500: "#9b8d42",
          600: "#7a6e31",
        },
        high: "#2f7a4b",   // high-confidence surface accent
        medium: "#a16b22", // medium-confidence surface accent
        low: "#9a3b36",    // low-confidence surface accent
      },
      fontFamily: {
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Inter",
          "sans-serif",
        ],
        serif: ["Iowan Old Style", "Charter", "Georgia", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      maxWidth: {
        reading: "42rem",
      },
      typography: {
        DEFAULT: {
          css: { maxWidth: "none" },
        },
      },
    },
  },
  plugins: [],
};
