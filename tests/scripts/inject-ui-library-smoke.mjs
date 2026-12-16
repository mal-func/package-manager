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
import { ElButton, ElInput } from "element-plus";
</script>
<template><section aria-label="UI library smoke test"><ElButton>Library button</ElButton><ElInput aria-label="Library input" /></section></template>`,
    vuetify: `<script setup lang="ts">
import { VBtn, VTextField } from "vuetify/components";
</script>
<template><section aria-label="UI library smoke test"><VBtn>Library button</VBtn><VTextField label="Library input" /></section></template>`,
    quasar: `<script setup lang="ts">
import { QBtn, QInput } from "quasar";
</script>
<template><section aria-label="UI library smoke test"><QBtn label="Library button" /><QInput label="Library input" /></section></template>`,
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
    fs.writeFileSync(componentPath, component + "\\n");
    const mainPath = path.join(directory, "src", "main.tsx");
    let main = fs.readFileSync(mainPath, "utf8");
    if (!main.includes('import LibrarySmoke from "./LibrarySmoke";')) {
        main = main.replace('import App from "./app/App";', 'import App from "./app/App";\\nimport LibrarySmoke from "./LibrarySmoke";');
    }
    if (!main.includes("<LibrarySmoke />")) {
        main = main.replace("<App />", "<><App /><LibrarySmoke /></>");
    }
    if (!main.includes("<LibrarySmoke />")) throw new Error("Could not attach React library smoke component to the app entry point.");
    fs.writeFileSync(mainPath, main);
} else if (framework === "vue") {
    const component = vueComponents[library];
    if (!component) throw new Error(`Unsupported Vue UI library: ${library}`);
    fs.writeFileSync(path.join(directory, "src", "LibrarySmoke.vue"), component + "\\n");
    const appPath = path.join(directory, "src", "App.vue");
    let app = fs.readFileSync(appPath, "utf8");
    if (!app.includes("<LibrarySmoke />")) {
        app = app.replace("<RouterView />", "<RouterView /><LibrarySmoke />");
        app = app.replace("<template>", '<script setup lang="ts">\\nimport LibrarySmoke from "./LibrarySmoke.vue";\\n</script>\\n<template>');
    }
    if (!app.includes("<LibrarySmoke />")) throw new Error("Could not attach Vue library smoke component to App.vue.");
    fs.writeFileSync(appPath, app);
} else {
    throw new Error(`Unsupported frontend framework: ${framework}`);
}
