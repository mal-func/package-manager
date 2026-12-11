import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { promptForLibraries } from "../../src/cli/prompts.js";

const manifest = {
    libraries: {
        frontends: { react: { ui: { options: [
            { id: "none", name: "None", default: true },
            { id: "mui", name: "MUI", default: false }
        ] } } },
        backends: { express: { validation: { options: [
            { id: "zod", name: "Zod", default: true },
            { id: "joi", name: "Joi", default: false }
        ] } } }
    }
};
const selection = { frontend: { id: "react" }, backend: { id: "express" } };

test("prompts for UI and backend validation libraries", async () => {
    const answers = ["2", "2"];
    const prompts = [];
    const result = await promptForLibraries(manifest, selection, {
        output: new PassThrough(),
        askQuestion: async message => { prompts.push(message); return answers.shift(); }
    });
    assert.deepEqual(result, { frontendUi: "mui", backendValidation: "joi" });
    assert.equal(prompts.length, 2);
});

test("uses supplied flags without prompting for those selections", async () => {
    const prompts = [];
    const result = await promptForLibraries(manifest, selection, {
        frontendUi: "mui",
        output: new PassThrough(),
        askQuestion: async message => { prompts.push(message); return "1"; }
    });
    assert.deepEqual(result, { frontendUi: "mui", backendValidation: "zod" });
    assert.equal(prompts.length, 1);
});
