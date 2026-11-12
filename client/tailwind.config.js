/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        treasury: {
          dark: "#0f172a",    
          primary: "#1e293b", 
          accent: "#3b82f6",  
          success: "#10b981", 
          text: "#f8fafc"     
        }
      }
    },
  },
  plugins: [],
}   