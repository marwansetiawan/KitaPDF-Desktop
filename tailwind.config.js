/** Tailwind di-build lokal (offline-friendly), bukan lewat CDN. */
module.exports = {
  darkMode: 'class',
  content: ['./src/index.html', './src/js/**/*.js'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: { brand: { red: '#E5322D' } }
    }
  }
};
