/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0b0b14",
        surface: "#15151f",
        accent: "#56f1d4"
      },
    }
  },
  plugins: []
};
