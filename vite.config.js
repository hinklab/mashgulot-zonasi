import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
/** CrazyGames uchun yig'ma (--mode portal, src/portal.js): saytning o'ziga tegishli teglar olinadi, til tanlanguncha o'zbekcha "Yuklanmoqda" ko'rinib qolmaydi */
const portal = { name: 'portal', transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<meta (?:property="og:|name="(?:twitter:|description"))[^>]*>|<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, '').replace('<html lang="uz">', '<html lang="">').replace('</style>', '[lang=""] #bootT{visibility:hidden}</style>') } };

// Build natijasi bitta HTML fayl: ikki marta bosib ochsa ham ishlaydi
export default defineConfig(({ mode }) => ({ plugins: [mode === 'portal' && portal, viteSingleFile()], server: { port: 5173, strictPort: true }, ...(mode === 'portal' ? { publicDir: false, build: { outDir: 'dist-portal' } } : {}) }));
