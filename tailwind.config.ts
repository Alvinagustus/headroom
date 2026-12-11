import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        canvas: "var(--canvas)",
        card: "var(--card)",
        line: "var(--line)",
        ink: "var(--ink)",
        "ink-2": "var(--ink-2)",
        "safe-fg": "var(--safe-fg)",
        "safe-bg": "var(--safe-bg)",
        "tight-fg": "var(--tight-fg)",
        "tight-bg": "var(--tight-bg)",
        "over-fg": "var(--over-fg)",
        "over-bg": "var(--over-bg)",
      },
    },
  },
  plugins: [],
};

export default config;
