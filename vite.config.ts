import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "");
	return {
		plugins: [react()],
		server: {
			proxy: {
				"/api": {
					target: env.VITE_API_PROXY_TARGET || "http://localhost:8002",
					changeOrigin: true,
				},
			},
		},
		test: {
			// Playwright specs live in e2e/ and run with `npm run test:e2e`.
			exclude: ["e2e/**", "node_modules/**", "dist/**"],
		},
		resolve: {
			alias: {
				"@": path.resolve(__dirname, "./src"),
			},
		},
	};
});
