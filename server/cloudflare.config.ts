import { bindings, defineConfig, triggers } from "cf/config";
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
				"/desktop/preview.mp4",
				"/desktop/nekomu.msix",
				"/desktop/update.json",
				"/desktop/nekomu-arm64.msix",
				"/desktop/update-arm64.json",
				"/desktop/nekomu.dmg",
				"/desktop/update-macos.json",
			],
		},
		domains: [
			rpID,
		],
		// Homes nobody has used for two years, daily at 4:20 in Japan.
		triggers: [
			triggers.scheduled({ schedule: "20 19 * * *" }),
		],
		env: {
			DESKTOP: bindings.kv({
				id: "c70416b99f1746619ec8f70be4bbab7a",
			}),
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
