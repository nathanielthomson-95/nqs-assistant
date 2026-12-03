/// <reference types="vite/client" />

// Types for environment variables we read at runtime. Add new ones here
// when they're added to the Vercel / .env.local build.
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
