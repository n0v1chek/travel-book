/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#edfcf9',
          100: '#d2f7f0',
          200: '#a9ede2',
          300: '#72ddd0',
          400: '#3fc5b8',
          500: '#2D7A6E', // Main
          600: '#1d8a7c',
          700: '#1c6f64',
          800: '#1b5851',
          900: '#1a4944',
        },
        secondary: {
          50: '#fef6ee',
          100: '#fcebd7',
          200: '#f8d3ae',
          300: '#f4b57a',
          400: '#F4A261', // Main
          500: '#ec7c2f',
          600: '#dd6224',
          700: '#b84a20',
          800: '#933c21',
          900: '#77331e',
        },
        accent: {
          50: '#fef3f2',
          100: '#fee4e2',
          200: '#ffcdc8',
          300: '#fda9a2',
          400: '#E76F51', // Main
          500: '#e64d38',
          600: '#d33121',
          700: '#b12518',
          800: '#922318',
          900: '#79231b',
        },
        dark: '#1A1A2E',
        light: '#FAFAF9',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
