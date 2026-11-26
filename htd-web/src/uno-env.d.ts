// The UnoCSS virtual module (008 P7.1). Vite serves the generated
// stylesheet from `virtual:uno.css`; vite/client's ambient `*.css` module
// covers the import mechanically — this declaration names it, so the
// stylesheet's provenance is explicit at the one place it is imported.

declare module "virtual:uno.css";
