# create-cdis

**create-cdis** is the npm initializer for CDIS. It is a lightweight launcher around the separately published **cdis-template** package; project generation and template inspection are implemented by the core CLI.

## Requirements

- Node.js 22.9 or newer
- npm 10 or newer

## Usage

Start interactive project creation:

~~~bash
npm create cdis@latest
~~~

Provide a project name:

~~~bash
npm create cdis@latest -- my-project
~~~

Select a stack non-interactively:

~~~bash
npm create cdis@latest -- portal --frontend react --backend express
npm create cdis@latest -- portal --frontend vue --backend express
npm create cdis@latest -- portal --frontend react --backend fastapi
npm create cdis@latest -- portal --frontend vue --backend fastapi
~~~

Optional library choices are also available during interactive creation. You can select a React/Vue UI library and, for Express, a request-validation library. Non-interactive examples:

~~~bash
npm create cdis@latest -- portal --frontend react --backend express --frontend-ui mui --backend-validation joi
npm create cdis@latest -- portal --frontend vue --backend fastapi --frontend-ui primevue
~~~

Supported frontend choices are MUI, Chakra UI, Ant Design and Mantine for React; PrimeVue, Element Plus, Vuetify, Quasar and Naive UI for Vue. The default `none` choice preserves the template's existing UI. Express supports Zod (default) or Joi. FastAPI uses its native Pydantic validation and has no alternative validator.

Selecting a UI library installs it and performs its required provider/plugin setup; it does not redesign existing screens. Developers can adopt its components and align their styling with CDIS design tokens. The CLI does not automatically add library-wide CSS resets or stylesheets. Selecting Joi changes the generated Express DTO schemas and validation middleware; it is more than a dependency-only installation.

Forward template commands and help to the core CLI:

~~~bash
npm create cdis@latest -- --help
npm create cdis@latest -- template options
npm create cdis@latest -- template info
npm create cdis@latest -- template versions
~~~

The initializer depends on a compatible published **cdis-template** version. Installing the initializer does not install a second, separate generator implementation.
