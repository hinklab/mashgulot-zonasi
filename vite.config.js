import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// Build natijasi bitta HTML fayl: ikki marta bosib ochsa ham ishlaydi
export default defineConfig({ plugins: [viteSingleFile()], server: { port: 5173, strictPort: true } });
