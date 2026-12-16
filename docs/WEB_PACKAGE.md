# Small web deployment package

Run `npm run build:web-package` after installing the repository dependencies.
The command builds the shared workspace and the Next.js web application,
copies the web static files into its standalone output, measures the output,
and fails if it exceeds 700 MiB. The isolated build directory does not replace
the `.next` directory used by the local development server.

Deploy only `apps/web/.next-package/standalone`, not the repository root or
the rest of `.next-package`. From the deployed package directory, start the
web server with `node apps/web/server.js`. Set `PORT`, `HOSTNAME` (usually
`0.0.0.0`), and `API_URL` to the address of the separately hosted API.
Build on the deployment platform and architecture so native dependencies
match the runtime. The package is web only; the API and PostgreSQL remain
separate services, and their sizes and memory are not included in this limit.

The Wasmer repository-import workflow previously tested copies the whole
repository after building and performs its own dependency installation. It
will not automatically deploy only this directory. Configure a deployment
workflow that uses the standalone directory as its artifact; the package
size alone does not establish compatibility with Wasmer's Node runtime or
guarantee that Wasmer's builder stays below its memory limit.
