import type { Preview } from "@storybook/react-vite";
import "@wirework/react/styles.css";
import "@wirework/antd-widgets/styles.css";
// The page's structure is edited in the package's text editor.
import "@wirework/text-editor/styles.css";
import "../src/styles.css";

const preview: Preview = {
  parameters: {
    layout: "padded",
    controls: { expanded: true },
  },
};

export default preview;
