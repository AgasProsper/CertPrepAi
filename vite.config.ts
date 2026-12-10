import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          const normalizedId = id.replace(/\\/g, '/');
          if (normalizedId.includes('/react/') || normalizedId.includes('/react-dom/') || normalizedId.includes('/react-router')) return 'vendor-react';
          if (normalizedId.includes('/recharts/') || normalizedId.includes('/d3-')) return 'vendor-charts';
          if (normalizedId.includes('/xlsx/')) return 'vendor-spreadsheet';
          if (normalizedId.includes('/@microsoft/teams-js/')) return 'vendor-teams';
          if (normalizedId.includes('/lucide-react/')) return 'vendor-icons';
        },
      },
    },
  },
});
