/** The icon of a crumb or of an option it offers. */
import type { ComponentType } from "react";
import type { MenuIcons } from "./antd-menu";

/** The icon a crumb or an option names; nothing for none, or for a name nobody registered. */
export function CrumbIcon({ icons, name }: { icons: MenuIcons; name: string | undefined }) {
  const Icon: ComponentType | undefined = name !== undefined && Object.hasOwn(icons, name) ? icons[name] : undefined;
  return Icon === undefined ? null : (
    <span className="ww-crumb__icon" aria-hidden>
      <Icon />
    </span>
  );
}
