/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/*.html', './src/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        'brand-red': '#E5322D'
      }
    }
  },
  plugins: []
};
