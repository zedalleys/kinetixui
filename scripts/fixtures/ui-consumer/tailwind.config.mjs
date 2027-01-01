import preset from "@kinetixui/ui/tailwind.config";

/** The glob packages/ui/README.md gives consumers, one level up because the builds share node_modules. */
export default {
  presets: [preset],
  content: ["./app/**/*.jsx", "../node_modules/@kinetixui/ui/dist/**/*.js"],
};
