import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canopy: {
          50: "#eef6f2",
          100: "#d4e8de",
          200: "#aad2bf",
          300: "#78b498",
          400: "#4b9172",
          500: "#2e7356",
          600: "#215a42",
          700: "#194735",
          800: "#163c2e",
          900: "#0e291f",
          950: "#081812",
        },
        harvest: {
          50: "#fffbeb",
          100: "#fef3c7",
          200: "#fde68a",
          300: "#fcd34d",
          400: "#fbbf24",
          500: "#d97706",
          600: "#b45309",
          700: "#92400e",
          800: "#78350f",
        },
        canvas: {
          DEFAULT: "#f7f6f1",
          elevated: "#ffffff",
          muted: "#eeece3",
          border: "#d8d4c6",
        },
        soil: {
          DEFAULT: "#1c241e",
          secondary: "#47524a",
          muted: "#657068",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "var(--font-noto-telugu)",
          "var(--font-noto-devanagari)",
          "var(--font-noto-tamil)",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(22, 60, 46, 0.06), 0 4px 12px rgba(22, 60, 46, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
