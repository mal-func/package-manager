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

Forward template commands and help to the core CLI:

~~~bash
npm create cdis@latest -- --help
npm create cdis@latest -- template options
npm create cdis@latest -- template info
npm create cdis@latest -- template versions
~~~

The initializer depends on a compatible published **cdis-template** version. Installing the initializer does not install a second, separate generator implementation.
