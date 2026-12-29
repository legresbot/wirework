/**
 * THE DIALOG a widget is added and set up in (doc/ADR/0026-customization-ux.md "Adding a widget") — ONLY presentation
 * (logic in use-widget-dialog and use-dialog-frame): beside what it is about, dragged by its title, pulled at its
 * corner; on a phone a sheet from the bottom. Its foot stays in sight however long what is in it is.
 */
import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftOutlined, CloseOutlined, SettingOutlined } from "@ant-design/icons";
import { Button, Flex, Typography } from "antd";
import type { WidgetDialogState } from "./use-widget-dialog";

export interface WidgetDialogProps {
  dialog: WidgetDialogState;
  testId: string;
  title: string;
  /** The placed widget it is about. */
  cell?: string;
  onBack?: (() => void) | undefined;
  closeTestId?: string;
  foot: ReactNode;
  children: ReactNode;
}

export function WidgetDialog({
  dialog,
  testId,
  title,
  cell,
  onBack,
  closeTestId = "dialog-close",
  foot,
  children,
}: WidgetDialogProps) {
  const {
    roomRef,
    onFocus,
    dialogRef,
    isSheet,
    isUnseen,
    isInFront,
    toFront,
    style,
    questionHolder,
    close,
    onKeyDown,
    onTitlePress,
    corner,
  } = dialog;
  const titleId = useId();
  return (
    <>
      {/* Beside the dialog, not in it: the keys pressed in the question are the question's. */}
      {questionHolder}
      {/* On the BODY: the page may stand in a layer of its own, which what the host shows beside it lies over. A Flex,
          because it brings the theme's colours along (`--ant-…`), which only stand on antd's own elements. */}
      {createPortal(
        <Flex
          vertical
          ref={roomRef}
          className="ww-widget-dialog-room"
          data-front={isInFront}
          data-unseen={isUnseen}
          inert={isUnseen}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="ww-widget-dialog"
            data-testid={testId}
            data-cell={cell}
            data-sheet={isSheet}
            style={style}
            onFocus={onFocus}
            onPointerDown={toFront}
            onKeyDown={onKeyDown}
          >
            <div className="ww-widget-dialog-head" data-testid="dialog-head" onPointerDown={onTitlePress}>
              {onBack === undefined ? null : (
                <Button
                  type="text"
                  icon={<ArrowLeftOutlined aria-hidden />}
                  aria-label="Back to all widgets"
                  data-testid="dialog-back"
                  onClick={onBack}
                />
              )}
              <Typography.Title level={4} id={titleId} className="ww-widget-dialog-title">
                {title}
              </Typography.Title>
              <Button
                type="text"
                icon={<CloseOutlined aria-hidden />}
                aria-label="Close"
                data-testid={closeTestId}
                onClick={close}
              />
            </div>
            <div className="ww-widget-dialog-body">{children}</div>
            <div className="ww-widget-dialog-foot">{foot}</div>
            {isSheet ? null : (
              <button
                type="button"
                className="ww-widget-dialog-corner"
                data-testid="dialog-corner"
                aria-label="Size of this dialog: pull, or use the arrow keys"
                title="Pull to resize. Press twice for its own size."
                {...corner}
              />
            )}
          </div>
        </Flex>,
        document.body,
      )}
    </>
  );
}

/** Opens the steps at the side, and closes them. */
export function MoreButton({ more, onPress }: { more: boolean; onPress: () => void }) {
  return (
    <Button
      type="text"
      icon={<SettingOutlined aria-hidden />}
      data-testid="dialog-more"
      aria-expanded={more}
      onClick={onPress}
    >
      {more ? "Fewer options" : "More options"}
    </Button>
  );
}
