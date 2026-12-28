import type { StorybookConfig } from "@storybook/react-vite";

/** Storybook for the css-grid engine: a page read, and the same page with the tools of edit mode over it. */
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  framework: { name: "@storybook/react-vite", options: {} },
  // The stories double as tests: `vitest.config.ts` runs every one in Edge.
  addons: ["@storybook/addon-vitest"],
};

export default config;
