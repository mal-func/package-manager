import test from "node:test";
import assert from "node:assert/strict";
import { resolveLibrarySelection } from "../../src/template/libraries.js";

const manifest = {
    name: "test-template", schemaVersion: "1.0",
    frontends: [{ id: "react", path: "front-end/react", default: true }],
    backends: [{ id: "express", path: "back-end/express", default: true }],
    libraries: {
        frontends: { react: { ui: { options: [
            { id: "none", default: true }, { id: "mui", default: false }
        ] } } },
        backends: { express: { validation: { options: [
            { id: "zod", default: true }, { id: "joi", default: false }
        ] } } }
    }
};

const stack = {
    frontend: { id: "react", path: "front-end/react" },
    backend: { id: "express", path: "back-end/express" }
};

test("uses manifest defaults for optional libraries", () => {
    const result = resolveLibrarySelection(manifest, stack);
    assert.equal(result.frontendUi, "none");
    assert.equal(result.backendValidation, "zod");
});

test("resolves explicit library IDs", () => {
    const result = resolveLibrarySelection(manifest, stack, { frontendUi: "mui", backendValidation: "joi" });
    assert.equal(result.frontendUi, "mui");
    assert.equal(result.backendValidation, "joi");
    assert.equal(result.frontendUiOption.id, "mui");
});

test("rejects unknown UI library IDs", () => {
    assert.throws(() => resolveLibrarySelection(manifest, stack, { frontendUi: "bootstrap" }), /Unknown frontend UI library/);
});

test("rejects unknown backend validation IDs", () => {
    assert.throws(() => resolveLibrarySelection(manifest, stack, { backendValidation: "yup" }), /Unknown backend validation library/);
});
