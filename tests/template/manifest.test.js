import test from "node:test";
import assert from "node:assert/strict";
import { validateManifest } from "../../src/template/manifest.js";

const valid = {
    name: "test-template",
    schemaVersion: "1.0",
    frontends: [
        { id: "react", path: "front-end/react", default: true },
        { id: "vue", path: "front-end/vue", default: false }
    ],
    backends: [
        { id: "express", path: "back-end/express", default: true },
        { id: "fastapi", path: "back-end/fastapi", default: false }
    ],
    compatibility: {
        react: ["express", "fastapi"],
        vue: ["express"]
    }
};

test("accepts a valid selection manifest", () => assert.equal(validateManifest(valid), valid));
test("accepts legacy manifests without selection fields", () => {
    assert.doesNotThrow(() => validateManifest({ name: "legacy", schemaVersion: "1.0", components: [] }));
});
test("requires both frontend and backend arrays", () => {
    assert.throws(() => validateManifest({ ...valid, backends: undefined }), /must define both/);
});
test("rejects duplicate technology ids", () => {
    const value = structuredClone(valid);
    value.frontends.push({ id: "react", path: "front-end/react2", default: false });
    assert.throws(() => validateManifest(value), /Duplicate technology id/);
});
test("requires exactly one default in each category", () => {
    const value = structuredClone(valid);
    value.backends[1].default = true;
    assert.throws(() => validateManifest(value), /exactly one default technology/);
});
test("rejects paths that escape the template root", () => {
    const value = structuredClone(valid);
    value.frontends[0].path = "../outside";
    assert.throws(() => validateManifest(value), /unsafe path/);
});
test("rejects unknown backend IDs in compatibility", () => {
    const value = structuredClone(valid);
    value.compatibility.react = ["express", "django"];
    assert.throws(() => validateManifest(value), /unknown backend/);
});
test("requires a compatibility entry for every frontend", () => {
    const value = structuredClone(valid);
    delete value.compatibility.vue;
    assert.throws(() => validateManifest(value), /Compatibility for frontend 'vue'/);
});

test("rejects technology paths outside their category directory", () => {
    const value = structuredClone(valid);
    value.frontends[0].path = "back-end/react";
    assert.throws(() => validateManifest(value), error => error.message.includes("must be located under 'front-end/'"));
});

test("accepts safe root-level include paths", () => {
    const value = structuredClone(valid);
    value.files = { include: [".gitignore"], exclude: [".env", "node_modules"] };
    assert.equal(validateManifest(value), value);
});

test("rejects unsafe explicitly included paths", () => {
    const value = structuredClone(valid);
    value.files = { include: ["../secrets.txt"] };
    assert.throws(() => validateManifest(value), /files.include/);
});

test("accepts declared linter alternatives with one default", () => {
    const value = structuredClone(valid);
    value.tooling = {
        frontends: { react: { linting: { options: [
            { id: "eslint", default: true }, { id: "biome", default: false }
        ] } } }
    };
    assert.equal(validateManifest(value), value);
});

test("rejects tooling options without exactly one default", () => {
    const value = structuredClone(valid);
    value.tooling = {
        frontends: { react: { linting: { options: [
            { id: "eslint", default: false }, { id: "biome", default: false }
        ] } } }
    };
    assert.throws(() => validateManifest(value), /exactly one default option/);
});


test("accepts manifest-declared frontend and backend libraries", () => {
    const value = structuredClone(valid);
    value.libraries = {
        frontends: { react: { ui: { options: [
            { id: "none", default: true, dependencies: {} },
            { id: "mui", default: false, dependencies: { "@mui/material": "^7.3.1" } }
        ] } } },
        backends: { express: { validation: { options: [
            { id: "zod", default: true, dependencies: {} },
            { id: "joi", default: false, dependencies: { joi: "^18.0.1" } }
        ] } } }
    };
    assert.equal(validateManifest(value), value);
});

test("rejects library declarations without exactly one default", () => {
    const value = structuredClone(valid);
    value.libraries = {
        frontends: { react: { ui: { options: [
            { id: "none", default: false }, { id: "mui", default: false }
        ] } } }
    };
    assert.throws(() => validateManifest(value), /exactly one default option/);
});

test("rejects library options referencing unknown technology IDs", () => {
    const value = structuredClone(valid);
    value.libraries = {
        frontends: { angular: { ui: { options: [{ id: "none", default: true }] } } }
    };
    assert.throws(() => validateManifest(value), /unknown technology 'angular'/);
});


test("accepts supported UI provider and Vite setup declarations", () => {
    const value = structuredClone(valid);
    value.libraries = {
        frontends: {
            react: { ui: { options: [
                { id: "none", default: true, dependencies: {} },
                { id: "chakra", default: false, setup: "chakra", dependencies: { "@chakra-ui/react": "^3.0.0" } }
            ] } },
            vue: { ui: { options: [
                { id: "none", default: true, dependencies: {} },
                { id: "quasar", default: false, setup: "quasar", dependencies: { quasar: "^2.20.0" }, devDependencies: { "@quasar/vite-plugin": "^2.0.0" } }
            ] } }
        }
    };
    assert.equal(validateManifest(value), value);
});
