import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyLibrarySelection } from "../../src/template/libraries.js";

test("installs selected frontend and backend libraries and regenerates affected lockfiles", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-libraries-"));
    const calls = [];
    try {
        const react = path.join(root, "front-end/react");
        const express = path.join(root, "back-end/express");
        fs.mkdirSync(react, { recursive: true });
        fs.mkdirSync(express, { recursive: true });
        fs.mkdirSync(path.join(express, "src"), { recursive: true });
        fs.writeFileSync(path.join(react, "package.json"), JSON.stringify({ dependencies: { react: "^19.0.0" } }));
        fs.writeFileSync(path.join(express, "package.json"), JSON.stringify({ dependencies: { express: "^5.0.0", zod: "^4.0.0" } }));
        const stack = {
            frontend: { id: "react", path: "front-end/react" },
            backend: { id: "express", path: "back-end/express" }
        };
        applyLibrarySelection(root, stack, {
            frontendUi: "mui",
            backendValidation: "joi",
            frontendUiOption: { id: "mui", dependencies: { "@mui/material": "^7.3.1" } },
            backendValidationOption: { id: "joi", dependencies: { joi: "^18.0.1" } }
        }, { regenerate: directory => calls.push(directory) });
        const reactPackage = JSON.parse(fs.readFileSync(path.join(react, "package.json"), "utf8"));
        const expressPackage = JSON.parse(fs.readFileSync(path.join(express, "package.json"), "utf8"));
        assert.equal(reactPackage.dependencies["@mui/material"], "^7.3.1");
        assert.equal(expressPackage.dependencies.joi, "^18.0.1");
        assert.equal(expressPackage.dependencies.zod, undefined);
        assert.equal(expressPackage.devDependencies.zod, "^4.4.3");
        assert.equal(fs.existsSync(path.join(express, "src/lib/validation/joiAdapter.ts")), true);
        assert.match(fs.readFileSync(path.join(express, "src/data-transfer-object/auth.dto.ts"), "utf8"), /fromJoi/);
        assert.match(fs.readFileSync(path.join(express, "src/middlewares/validate.ts"), "utf8"), /RequestSchema/);
        assert.equal(calls.length, 2);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("configures PrimeVue in the Vue application entry point", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-primevue-"));
    try {
        const vue = path.join(root, "front-end/vue");
        fs.mkdirSync(path.join(vue, "src"), { recursive: true });
        fs.writeFileSync(path.join(vue, "package.json"), JSON.stringify({ dependencies: { vue: "^3.5.0" } }));
        fs.writeFileSync(path.join(vue, "src/main.ts"), [
            'import { createApp } from "vue";',
            'import App from "./App.vue";',
            'createApp(App).use(createPinia()).mount("#app");'
        ].join("\n"));
        applyLibrarySelection(root, {
            frontend: { id: "vue", path: "front-end/vue" },
            backend: { id: "fastapi", path: "back-end/fastapi" }
        }, {
            frontendUi: "primevue",
            backendValidation: "pydantic",
            frontendUiOption: { id: "primevue", dependencies: { primevue: "^4.3.5" }, setup: "primevue" },
            backendValidationOption: { id: "pydantic", dependencies: {} }
        }, { regenerate: () => {} });
        const source = fs.readFileSync(path.join(vue, "src/main.ts"), "utf8");
        assert.match(source, /import PrimeVue from "primevue\/config"/);
        assert.match(source, /use\(PrimeVue, \{ theme: \{ preset: Aura \} \}\)/);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});


test("configures Chakra UI and Mantine React providers", () => {
    for (const [library, expected] of [
        ["chakra", /ChakraProvider value=\{defaultSystem\}/],
        ["mantine", /MantineProvider/],
        ["mui", /ThemeProvider theme=\{cdisTheme\}/]
    ]) {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), `cdis-${library}-`));
        try {
            const react = path.join(root, "front-end/react");
            fs.mkdirSync(path.join(react, "src"), { recursive: true });
            fs.writeFileSync(path.join(react, "package.json"), JSON.stringify({ dependencies: { react: "^19.0.0" } }));
            fs.writeFileSync(path.join(react, "src/main.tsx"), [
                'import React from "react";',
                'import { createRoot } from "react-dom/client";',
                'import App from "./app/App";',
                'createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);'
            ].join("\n"));
            applyLibrarySelection(root, {
                frontend: { id: "react", path: "front-end/react" },
                backend: { id: "fastapi", path: "back-end/fastapi" }
            }, {
                frontendUi: library,
                backendValidation: "pydantic",
                frontendUiOption: { id: library, dependencies: {}, setup: library },
                backendValidationOption: { id: "pydantic", dependencies: {} }
            }, { regenerate: () => {} });
            const source = fs.readFileSync(path.join(react, "src/main.tsx"), "utf8");
            assert.match(source, expected);
            assert.match(source, new RegExp(`from "@${library === "chakra" ? "chakra-ui/react" : library === "mantine" ? "mantine/core" : "mui/material/styles"}"`));
            if (library === "mui") {
                assert.match(source, /const cdisTheme = createTheme\(\)/);
                assert.doesNotMatch(source, /CssBaseline/);
            }
            if (library === "mantine") assert.doesNotMatch(source, /@mantine\/core\/styles\.css/);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    }
});

test("configures Vuetify and Quasar in the Vue app and Vite", () => {
    for (const library of ["vuetify", "quasar"]) {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), `cdis-${library}-`));
        try {
            const vue = path.join(root, "front-end/vue");
            fs.mkdirSync(path.join(vue, "src"), { recursive: true });
            fs.writeFileSync(path.join(vue, "package.json"), JSON.stringify({ dependencies: { vue: "^3.5.0" } }));
            fs.writeFileSync(path.join(vue, "src/main.ts"), [
                'import { createApp } from "vue";',
                'import { createPinia } from "pinia";',
                'import App from "./App.vue";',
                'const queryClient = {};',
                'createApp(App).use(createPinia()).use(router).mount("#app");'
            ].join("\n"));
            fs.writeFileSync(path.join(vue, "vite.config.ts"), [
                'import { defineConfig } from "vitest/config";',
                'import vue from "@vitejs/plugin-vue";',
                'export default defineConfig({ plugins: [vue()], });'
            ].join("\n"));
            applyLibrarySelection(root, {
                frontend: { id: "vue", path: "front-end/vue" },
                backend: { id: "fastapi", path: "back-end/fastapi" }
            }, {
                frontendUi: library,
                backendValidation: "pydantic",
                frontendUiOption: { id: library, dependencies: { [library === "vuetify" ? "vuetify" : "quasar"]: "^3.0.0" }, devDependencies: library === "quasar" ? { "@quasar/vite-plugin": "^2.0.0", "sass-embedded": "^1.93.2" } : undefined, setup: library },
                backendValidationOption: { id: "pydantic", dependencies: {} }
            }, { regenerate: () => {} });
            const main = fs.readFileSync(path.join(vue, "src/main.ts"), "utf8");
            const vite = fs.readFileSync(path.join(vue, "vite.config.ts"), "utf8");
            assert.doesNotMatch(main, /vuetify\/styles|quasar\/src\/css\/index\.sass/);
            if (library === "vuetify") {
                assert.match(main, /createVuetify\(\{ components, directives \}\)/);
                assert.match(main, /use\(cdisVuetify\)/);
            } else {
                assert.match(main, /use\(Quasar, \{ plugins: \{\} \}\)/);
                assert.match(vite, /quasar\(\)/);
                const pkg = JSON.parse(fs.readFileSync(path.join(vue, "package.json"), "utf8"));
                assert.equal(pkg.devDependencies["@quasar/vite-plugin"], "^2.0.0");
                assert.equal(pkg.devDependencies["sass-embedded"], "^1.93.2");
            }
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    }
});


test("registers Element Plus without importing its global stylesheet", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cdis-element-plus-"));
    try {
        const vue = path.join(root, "front-end/vue");
        fs.mkdirSync(path.join(vue, "src"), { recursive: true });
        fs.writeFileSync(path.join(vue, "package.json"), JSON.stringify({ dependencies: { vue: "^3.5.0" } }));
        fs.writeFileSync(path.join(vue, "src/main.ts"), [
            'import { createApp } from "vue";',
            'import { createPinia } from "pinia";',
            'import App from "./App.vue";',
            'createApp(App).use(createPinia()).mount("#app");'
        ].join("\\n"));
        applyLibrarySelection(root, {
            frontend: { id: "vue", path: "front-end/vue" },
            backend: { id: "fastapi", path: "back-end/fastapi" }
        }, {
            frontendUi: "element-plus",
            backendValidation: "pydantic",
            frontendUiOption: { id: "element-plus", dependencies: { "element-plus": "^2.9.3" }, setup: "element-plus" },
            backendValidationOption: { id: "pydantic", dependencies: {} }
        }, { regenerate: () => {} });
        const source = fs.readFileSync(path.join(vue, "src/main.ts"), "utf8");
        assert.match(source, /import ElementPlus from "element-plus"/);
        assert.match(source, /use\\(ElementPlus\\)/);
        assert.doesNotMatch(source, /element-plus\\/dist\\/index\\.css/);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
