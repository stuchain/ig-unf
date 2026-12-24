/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Black and white only. What a dot looks like says what it means, so nothing depends on colour.
      colors: {
        ink: "#111111",
        fog: "#EFEFF1",
        line: "#D9DADE",
        soft: "#55575D"
      },
      // One pace for everything: 150 ms for colour and presses, 220 ms for things that move (see styles.css).
      transitionTimingFunction: { DEFAULT: "cubic-bezier(0.2, 0, 0, 1)" },
      letterSpacing: { tighter: "-0.04em" },
      fontFamily: {
        sans: ['"Instrument Sans Variable"', '"Segoe UI"', "system-ui", "sans-serif"]
      }
    }
  },
  plugins: []
};
