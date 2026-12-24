/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Black and white only. What a dot looks like says what it means, so nothing depends on colour.
      // The values are in styles.css, once for light and once for dark.
      colors: {
        ...Object.fromEntries(["ink", "paper", "fog", "line", "soft"].map((name) => [name, `rgb(var(--${name}) / <alpha-value>)`]))
      },
      // Colours change in 150 ms. How things move is in styles.css.
      transitionTimingFunction: { DEFAULT: "cubic-bezier(0.2, 0, 0, 1)" },
      letterSpacing: { tighter: "-0.04em" },
      fontFamily: {
        sans: ['"Instrument Sans Variable"', '"Segoe UI"', "system-ui", "sans-serif"]
      }
    }
  },
  plugins: []
};
