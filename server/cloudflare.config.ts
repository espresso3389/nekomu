import { bindings, defineConfig } from "cf/config";
import { rpID } from "./site.js";

export default defineConfig({
	worker: {
		name: "nekomu",
		compatibilityDate: "2026-12-01",
		entrypoint: "worker.js",
		workersDev: false,
		previewUrls: false,
		assets: {
			runWorkerFirst: [
				"/api/*",
				"/notes/media/*",
			],
		},
		domains: [
			rpID,
		],
		env: {
			DB: bindings.d1({
				name: "nekomu-homes",
				id: "da7804db-0516-45fc-bdc3-f1cfb7c6a884",
			}),
			REGISTRATIONS: bindings.rateLimit({
				namespace: "1001",
				simple: {
					limit: 10,
					period: 60,
				},
			}),
			REQUESTS: bindings.rateLimit({
				namespace: "1002",
				simple: {
					limit: 120,
					period: 60,
				},
			}),
			ASSETS: bindings.assets(),
		},
	},
});
