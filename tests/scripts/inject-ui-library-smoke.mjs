import fs from "node:fs";
import path from "node:path";

const [directory, framework, library] = process.argv.slice(2);
if (!directory || !framework || !library) {
    throw new Error("Usage: node inject-ui-library-smoke.mjs <project-directory> <react|vue> <library>");
}

const reactComponents = {
    mui: `import { Button, TextField } from "@mui/material";
export default function LibrarySmoke() {
  return <section aria-label="UI library smoke test"><Button variant="contained">Library button</Button><TextField label="Library input" /></section>;
}`,
    chakra: `import { Button, Input } from "@chakra-ui/react";
export default function LibrarySmoke() {
  return <section aria-label="UI library smoke test"><Button>Library button</Button><Input aria-label="Library input" /></section>;
}`,
    antd: `import { Button, Input } from "antd";
export default function LibrarySmoke() {
  return <section aria-label="UI library smoke test"><Button>Library button</Button><Input aria-label="Library input" /></section>;
}`,
    mantine: `import { Button, TextInput } from "@mantine/core";
export default function LibrarySmoke() {
  return <section aria-label="UI library smoke test"><Button>Library button</Button><TextInput label="Library input" /></section>;
}`
};

const vueComponents = {
    primevue: `<script setup lang="ts">
import Button from "primevue/button";
import InputText from "primevue/inputtext";
</script>
<template><section aria-label="UI library smoke test"><Button label="Library button" /><InputText aria-label="Library input" /></section></template>`,
    "element-plus": `<script setup lang="ts">
import { ref } from "vue";
import { ElButton, ElInput } from "element-plus";
const inputValue = ref("");
</script>
<template><section aria-label="UI library smoke test"><ElButton>Library button</ElButton><ElInput v-model="inputValue" aria-label="Library input" /></section></template>`,
    vuetify: `<script setup lang="ts">
import { VBtn, VTextField } from "vuetify/components";
</script>
<template><section aria-label="UI library smoke test"><VBtn>Library button</VBtn><VTextField model-value="" label="Library input" /></section></template>`,
    quasar: `<script setup lang="ts">
import { QBtn, QInput } from "quasar";
</script>
<template><section aria-label="UI library smoke test"><QBtn label="Library button" /><QInput model-value="" label="Library input" /></section></template>`,
    "naive-ui": `<script setup lang="ts">
import { NButton, NInput } from "naive-ui";
</script>
<template><section aria-label="UI library smoke test"><NButton>Library button</NButton><NInput aria-label="Library input" /></section></template>`
};

fs.mkdirSync(path.join(directory, "src"), { recursive: true });

if (framework === "react") {
    const component = reactComponents[library];
    if (!component) throw new Error(`Unsupported React UI library: ${library}`);
    const componentPath = path.join(directory, "src", "LibrarySmoke.tsx");
    fs.writeFileSync(componentPath, component + "\n");
    const mainPath = path.join(directory, "src", "main.tsx");
    let main = fs.readFileSync(mainPath, "utf8");
    if (!main.includes('import LibrarySmoke from "./LibrarySmoke";')) {
        main = main.replace('import App from "./app/App";', 'import App from "./app/App";\nimport LibrarySmoke from "./LibrarySmoke";');
    }
    if (!main.includes("<LibrarySmoke />")) {
        main = main.replace("<App />", "<><App /><LibrarySmoke /></>");
    }
    if (!main.includes("<LibrarySmoke />")) throw new Error("Could not attach React library smoke component to the app entry point.");
    fs.writeFileSync(mainPath, main);
} else if (framework === "vue") {
    const component = vueComponents[library];
    if (!component) throw new Error(`Unsupported Vue UI library: ${library}`);
    fs.writeFileSync(path.join(directory, "src", "LibrarySmoke.vue"), component + "\n");
    const appPath = path.join(directory, "src", "App.vue");
    let app = fs.readFileSync(appPath, "utf8");
    if (!app.includes("<LibrarySmoke />")) {
        app = app.replace("<RouterView />", "<RouterView /><LibrarySmoke />");
        app = app.replace("<template>", '<script setup lang="ts">\nimport LibrarySmoke from "./LibrarySmoke.vue";\n</script>\n<template>');
    }
    if (!app.includes("<LibrarySmoke />")) throw new Error("Could not attach Vue library smoke component to App.vue.");
    fs.writeFileSync(appPath, app);
} else {
    throw new Error(`Unsupported frontend framework: ${framework}`);
}

const browserSmoke = `import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));

try {
  const response = await page.goto("http://127.0.0.1:4173", { waitUntil: "domcontentloaded" });
  assert.ok(response?.ok(), "Generated frontend preview should return a successful response.");

  const smokeRegion = page.getByRole("region", { name: "UI library smoke test" });
  await smokeRegion.waitFor({ state: "visible", timeout: 15000 }).catch(async error => { console.error("Browser page title:", await page.title()); console.error("Browser page URL:", page.url()); console.error("Browser page text:", (await page.locator("body").innerText()).slice(0, 3000)); console.error("Browser page errors:", pageErrors); throw error; });

  const button = smokeRegion.getByRole("button", { name: "Library button" });
  await button.waitFor({ state: "visible", timeout: 15000 });
  await button.click();

  const input = smokeRegion.locator("input").first();
  await input.waitFor({ state: "visible", timeout: 15000 });
  await input.fill("CDIS UI smoke test");
  await expect(input).toHaveValue("CDIS UI smoke test");
  assert.deepEqual(pageErrors, [], "Library smoke page should not throw browser runtime errors.");
} finally {
  await browser.close();
}
`;
fs.writeFileSync(path.join(directory, "library-smoke.e2e.mjs"), browserSmoke);
