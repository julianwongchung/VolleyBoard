import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        court: "#0f766e",
        line: "#f8fafc",
        ink: "#111827",
        clay: "#d97706"
      }
    }
  },
  plugins: []
};

export default config;
