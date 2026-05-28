/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        wc: {
          green: "#0a4d2e",
          gold: "#f5b942",
          ink: "#0a0e1a",
        },
      },
    },
  },
  plugins: [],
};
