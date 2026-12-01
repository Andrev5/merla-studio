/** Paleta y tipografías oficiales de Maison Merla */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        burdeos: { DEFAULT: '#440512', 700: '#360410', 600: '#5a0d1d', 100: '#f1e1dd', 50: '#f8eeeb' },
        crema: '#F7EDDD',
        superficie: '#FCF8F2',
        oro: { DEFAULT: '#C5A059', oscuro: '#7d5f22', claro: '#f3e7cc' },
        salvia: { DEFAULT: '#6B7A62', oscuro: '#4f5c48', claro: '#e5eae0' },
        lino: { DEFAULT: '#C4B5A3', claro: '#e6dccf' },
        topo: '#6f5f52', // texto secundario legible (el lino puro no alcanza contraste para texto)
        cacao: '#2E1D19',
        ambar: { DEFAULT: '#a8660f', claro: '#fbeccd' },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        script: ['"Pinyon Script"', 'cursive'],
        sans: ['Montserrat', 'system-ui', 'sans-serif'],
      },
      borderRadius: { tarjeta: '14px' },
      boxShadow: { suave: '0 1px 2px rgba(46,29,25,.05), 0 4px 14px rgba(46,29,25,.05)', elevada: '0 10px 30px rgba(46,29,25,.16)' },
    },
  },
  plugins: [],
};
