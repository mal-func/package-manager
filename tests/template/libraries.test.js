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


test("resolves the expanded React and Vue UI library choices", () => {
    const expanded = structuredClone(manifest);
    expanded.frontends.push({ id: "vue", path: "front-end/vue", default: false });
    expanded.libraries.frontends.react.ui.options.push(
        { id: "chakra", name: "Chakra UI", default: false, setup: "chakra", dependencies: { "@chakra-ui/react": "^3.0.0" } },
        { id: "mantine", name: "Mantine", default: false, setup: "mantine", dependencies: { "@mantine/core": "^8.0.0" } }
    );
    expanded.libraries.frontends.vue = { ui: { options: [
        { id: "none", default: true, dependencies: {} },
        { id: "vuetify", default: false, setup: "vuetify", dependencies: { vuetify: "^3.10.0" } },
        { id: "quasar", default: false, setup: "quasar", dependencies: { quasar: "^2.20.0" } },
        { id: "naive-ui", default: false, dependencies: { "naive-ui": "^2.42.0" } }
    ] } };
    const reactStack = { frontend: stack.frontend, backend: stack.backend };
    assert.equal(resolveLibrarySelection(expanded, reactStack, { frontendUi: "chakra" }).frontendUi, "chakra");
    assert.equal(resolveLibrarySelection(expanded, reactStack, { frontendUi: "mantine" }).frontendUi, "mantine");
    const vueStack = { frontend: { id: "vue", path: "front-end/vue" }, backend: stack.backend };
    for (const id of ["vuetify", "quasar", "naive-ui"]) {
        assert.equal(resolveLibrarySelection(expanded, vueStack, { frontendUi: id }).frontendUi, id);
    }
});
