import {defineConfig} from 'vite';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({root:'client',plugins:[tailwindcss()],build:{outDir:'../public',emptyOutDir:true}})
