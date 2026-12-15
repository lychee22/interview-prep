import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4173,
    strictPort: true,
    // tmp/ 下存放 Chrome 调试 profile，文件监视器扫描会导致
    // 「scandir ... Session Storage」崩溃（UNKNOWN -4094），必须排除。
    watch: {
      ignored: ['**/tmp/**'],
    },
  },
});
