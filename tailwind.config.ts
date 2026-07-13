import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        ui: ["Segoe UI", "system-ui", "sans-serif"],
        mono: ["Cascadia Code", "Consolas", "JetBrains Mono", "monospace"],
      },
      colors: {
        ide: {
          canvas: "#0a0b0d",
          panel: "#121418",
          chrome: "#1c1f26",
          border: "#252932",
          comment: "#52b788",
        },
      },
    },
  },
  plugins: [],
};

export default config;
