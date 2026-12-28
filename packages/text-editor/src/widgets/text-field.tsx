/** What both widgets stand in: the text's name above it, as every field has one, and the room for so many lines of it. */
import type { CSSProperties, ReactNode } from "react";
import { Typography } from "antd";

export interface TextFieldProps {
  /** Left out where the name is said elsewhere: the comparison has it over its side. */
  label?: string | undefined;
  rows: number;
  children: ReactNode;
}

/** The lines in view, for the stylesheet. */
interface Rows extends CSSProperties {
  "--ww-text-rows": number;
}

export function TextField({ label, rows, children }: TextFieldProps) {
  const style: Rows = { "--ww-text-rows": rows };
  return (
    <div className="ww-text-field" style={style}>
      {label === undefined ? null : <Typography.Text>{label}</Typography.Text>}
      {children}
    </div>
  );
}
