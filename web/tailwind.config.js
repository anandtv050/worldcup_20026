/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Surface scale — dark, slightly blue-tinted
        bg: {
          0: "#070A14",
          1: "#0B1020",
          2: "#0F162A",
        },
        // Brand
        brand: {
          50: "#ECFEFF",
          400: "#22D3EE",
          500: "#06B6D4",
          600: "#0891B2",
          700: "#0E7490",
        },
        // Accents
        accent: {
          400: "#FBBF24",
          500: "#F59E0B",
          600: "#D97706",
        },
        success: { 400: "#34D399", 500: "#10B981" },
        danger: { 400: "#F87171", 500: "#EF4444" },
        // Legacy aliases so existing classes still resolve
        "wc-ink": "#070A14",
        "wc-green": "#0E7490",
        "wc-gold": "#F59E0B",
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        display: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
      },
      backgroundImage: {
        "app-gradient":
          "radial-gradient(1200px 600px at 10% -10%, rgba(6,182,212,0.10), transparent 60%), radial-gradient(900px 500px at 110% 10%, rgba(245,158,11,0.08), transparent 55%), linear-gradient(180deg, #0B1020 0%, #070A14 100%)",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(255,255,255,0.05), 0 20px 40px -20px rgba(6,182,212,0.25)",
        card: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 30px 60px -30px rgba(0,0,0,0.6)",
      },
    },
  },
  plugins: [],
};
