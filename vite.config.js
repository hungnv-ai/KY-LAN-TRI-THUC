import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Ảnh 360° Trường VA (tour VR360) không cho trang khác tên miền dùng làm texture 3D (thiếu CORS)
// → game tải qua /vr360/ cùng tên miền. Khi chạy thử trên máy: Vite chuyển tiếp; trên Vercel: vercel.json.
const SCHOOL_TOUR_PROXY = {
  '/vr360': {
    target: 'https://vr360.vaschools.edu.vn',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/vr360/, ''),
  },
};

export default defineConfig({
  server: {
    open: true,
    proxy: SCHOOL_TOUR_PROXY,
  },
  preview: {
    proxy: SCHOOL_TOUR_PROXY,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1000, // three.js khá lớn
    rollupOptions: {
      // Hai trang: game (index.html) và quản trị (admin.html).
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
      },
    },
  },
});
