import type { StorybookConfig } from "@storybook/react-vite";

/** Storybook for the text editor: its plain components, and its two widgets driven through their own declarations. */
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  framework: { name: "@storybook/react-vite", options: {} },
  // The stories double as tests: `vitest.config.ts` runs every one in Microsoft Edge.
  addons: ["@storybook/addon-vitest"],
};

export default config;
