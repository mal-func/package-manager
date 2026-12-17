import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { promptForTechnologies } from "../../src/cli/prompts.js";

const manifest = {
    frontends: [
        { id: "react", name: "React", default: true },
        { id: "vue", name: "Vue", default: false }
    ],
    backends: [
        { id: "express", name: "Express", default: true },
        { id: "fastapi", name: "FastAPI", default: false }
    ],
    compatibility: { react: ["express", "fastapi"], vue: ["express"] }
};

async function runPrompt(answers, options = {}) {
    const output = new PassThrough();
    const prompts = [];
    const pending = [...answers];
    const result = await promptForTechnologies(manifest, {
        output, ...options,
        askQuestion: async message => {
            prompts.push(message);
            if (!pending.length) throw new Error("No test answer available.");
            return pending.shift();
        }
    });
    return { result, prompts, output };
}

test("prompts for both technologies and returns selected IDs", async () => {
    const { result, prompts } = await runPrompt(["2", "1"]);
    assert.deepEqual(result, { frontend: "vue", backend: "express" });
    assert.equal(prompts.length, 2);
});
test("filters backend choices using manifest compatibility", async () => {
    const { result, output } = await runPrompt(["2", "1"]);
    assert.deepEqual(result, { frontend: "vue", backend: "express" });
    assert.match(output.read().toString(), /1\) Express/);
    assert.doesNotMatch(output.read()?.toString() || "", /FastAPI/);
});
test("uses defaults when the user presses Enter", async () => {
    const { result } = await runPrompt(["", ""]);
    assert.deepEqual(result, { frontend: "react", backend: "express" });
});
test("prompts only for the technology not supplied as a flag", async () => {
    const { result, prompts } = await runPrompt(["1"], { frontend: "vue" });
    assert.deepEqual(result, { frontend: "vue", backend: "express" });
    assert.equal(prompts.length, 1);
});
test("does not prompt when both choices are supplied", async () => {
    const { result, prompts } = await runPrompt([], { frontend: "vue", backend: "express" });
    assert.deepEqual(result, { frontend: "vue", backend: "express" });
    assert.equal(prompts.length, 0);
});
test("re-prompts after an invalid answer", async () => {
    const { result, prompts } = await runPrompt(["invalid", "1", "1"]);
    assert.deepEqual(result, { frontend: "react", backend: "express" });
    assert.equal(prompts.length, 3);
});

import { promptForAuthentication } from "../../src/cli/prompts.js";

test("prompts only for authentication strategies marked available", async () => {
    const output = new PassThrough();
    const choices = [];
    const selected = await promptForAuthentication({
        authentication: {
            selection: { required: true, default: "password-session", prompt: "Choose auth" },
            options: [
                { id: "password-session", name: "Password/session", status: "available", default: true },
                { id: "oidc", name: "OIDC", status: "planned" },
                { id: "none", name: "No auth", status: "available" }
            ]
        }
    }, {
        output,
        askQuestion: async message => { choices.push(message); return "2"; }
    });
    assert.equal(selected, "none");
    assert.equal(choices.length, 1);
    const rendered = output.read().toString();
    assert.match(rendered, /Password\/session/);
    assert.match(rendered, /No auth/);
    assert.doesNotMatch(rendered, /OIDC/);
});

test("uses the only available strategy non-interactively", async () => {
    const result = await promptForAuthentication({
        authentication: {
            selection: { required: true, default: "password-session" },
            options: [
                { id: "password-session", name: "Password/session", status: "available", default: true },
                { id: "oidc", name: "OIDC", status: "planned" }
            ]
        }
    }, {});
    assert.equal(result, "password-session");
});


test("uses the manifest default without prompting when it is the only available provider", async () => {
    const output = new PassThrough();
    let prompted = false;
    const result = await promptForAuthentication({
        authentication: {
            selection: { required: true, default: "password-session" },
            options: [{ id: "password-session", status: "available" }]
        }
    }, {
        output,
        askQuestion: async () => { prompted = true; return "1"; }
    });
    assert.equal(result, "password-session");
    assert.equal(prompted, false);
});

test("pressing Enter selects the manifest default when multiple providers are available", async () => {
    const output = new PassThrough();
    const result = await promptForAuthentication({
        authentication: {
            selection: { required: true, default: "oidc", prompt: "Choose sign-in" },
            options: [
                { id: "password-session", name: "Password", status: "available" },
                { id: "oidc", name: "OIDC", status: "available" }
            ]
        }
    }, {
        output,
        askQuestion: async () => ""
    });
    assert.equal(result, "oidc");
});


test("uses the manifest authentication default for non-interactive multi-provider runs", async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const selected = await promptForAuthentication({
        authentication: {
            selection: { required: true, default: "password-session" },
            options: [
                { id: "password-session", status: "available", default: true },
                { id: "oidc", status: "available" }
            ]
        }
    }, { input, output });
    assert.equal(selected, "password-session");
});
