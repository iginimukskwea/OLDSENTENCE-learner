/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        washi: '#f4efe4',
        washiDeep: '#ece4d2',
        ink: '#26241f',
        inkSoft: '#5b554a',
        ai: '#2f4a63',
        aiSoft: '#4a6b87',
        shu: '#b4432c',
        shuSoft: '#c96a52',
        matcha: '#5f6f4c',
        gold: '#b08d3f'
      },
      fontFamily: {
        mincho: [
          '"Hiragino Mincho ProN"',
          '"Yu Mincho"',
          '"YuMincho"',
          '"Noto Serif JP"',
          'serif'
        ],
        gothic: [
          '"Hiragino Sans"',
          '"Yu Gothic"',
          '"YuGothic"',
          '"Noto Sans JP"',
          'sans-serif'
        ]
      },
      boxShadow: {
        card: '0 1px 2px rgba(38,36,31,0.06), 0 10px 30px rgba(38,36,31,0.08)',
        lift: '0 2px 4px rgba(38,36,31,0.08), 0 16px 40px rgba(38,36,31,0.12)'
      }
    }
  },
  plugins: []
};
