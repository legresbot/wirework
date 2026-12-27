/**
 * WHAT THE PAGE IS SHOWN AS, said as a sentence — render-only (doc/ADR/0026-customization-ux.md): "Showing My version
 * · Back to the original". A list only where there is something to choose between; one version alone is a word, not a
 * control. Whose a version is, is its group's caption in the list. Shown as somebody else sees it, the page says so,
 * with the way back to one's own.
 */
import { useId } from "react";
import { DeleteOutlined, UndoOutlined } from "@ant-design/icons";
import { Button, Select } from "antd";
import type { AudienceOption, PageToolbarState, PageViewKind, PageViewsState } from "@wirework/builder";
import { forAudience, viewTitle, type CustomizeTexts } from "./customize-texts";
import type { CustomizeUi } from "./use-customize-ui";

const KINDS: readonly PageViewKind[] = ["base", "role", "user"];

/** The views to choose from, grouped by whose they are. */
function ViewSelect({ id, views, texts, ui }: { id: string; views: PageViewsState } & Pick<Props, "texts" | "ui">) {
  const group = (kind: PageViewKind) => ({
    label: texts.groups[kind],
    title: texts.groups[kind],
    options: views.views
      .filter((view) => view.kind === kind)
      .map((view) => ({ value: view.name, title: viewTitle(view, texts), label: viewTitle(view, texts) })),
  });
  return (
    <Select
      id={id}
      data-testid="page-view-select"
      className="ww-customize-view-select"
      placeholder={texts.labels.chooseView}
      showSearch={{ optionFilterProp: "title" }}
      popupMatchSelectWidth={false}
      {...(views.shown === undefined ? {} : { value: views.shown.name })}
      onChange={(name: string) => ui.guarded(() => ui.settled(views.select(name)))}
      options={KINDS.map(group).filter((entry) => entry.options.length > 0)}
    />
  );
}

interface Props {
  toolbar: PageToolbarState;
  audience: AudienceOption;
  views: PageViewsState | undefined;
  texts: CustomizeTexts;
  ui: CustomizeUi;
}

export function ViewSwitcher({ toolbar, audience, views, texts, ui }: Props) {
  const id = useId();
  const { labels } = texts;
  const shown = views?.shown;
  const customized = views?.customized;
  /** What is refused is another page's: nothing of this one goes, so it is no way "back". */
  const elsewhere = customized?.refused?.here === false;
  const mine = toolbar.audience.options.find((option) => option.kind === "me");
  const sentence = forAudience(texts.showing, audience);
  return (
    <div
      className="ww-customize-views"
      data-testid="page-views"
      data-audience={audience.value}
      {...(shown === undefined ? {} : { "data-kind": shown.kind, "data-shown": shown.name })}
    >
      {views !== undefined && views.viewsLock === undefined && views.views.length > 1 ? (
        <>
          <label htmlFor={id} className="ww-customize-label">
            {sentence}
          </label>
          <ViewSelect id={id} views={views} texts={texts} ui={ui} />
        </>
      ) : audience.kind === "everyone" ? (
        <strong>{sentence}</strong>
      ) : shown === undefined ? null : (
        <>
          {/* The spaces are for whoever takes the text without the styles. */}
          <span className="ww-customize-label">{sentence}</span>{" "}
          <strong data-testid="page-view-only">{viewTitle(shown, texts)}</strong>
        </>
      )}{" "}
      {customized !== undefined && !elsewhere && shown?.kind !== "user" ? (
        <span>{customized.refused ? labels.withoutOwn : labels.changedWidgets}</span>
      ) : null}
      {customized === undefined ? null : (
        // Two buttons, never one that changes its words: the first goes with what it deleted, and the keyboard goes on.
        <Button
          key={elsewhere ? "refused" : "original"}
          type="link"
          className="ww-customize-link"
          icon={elsewhere ? <DeleteOutlined /> : <UndoOutlined />}
          data-testid={elsewhere ? "page-delete-refused" : "page-original"}
          disabled={views?.canGoBack !== true}
          onClick={ui.confirmOriginal}
        >
          {elsewhere ? labels.deleteRefused : labels.backToOriginal}
        </Button>
      )}
      {audience.kind === "me" || mine === undefined || mine.lock !== undefined ? null : (
        <Button
          type="link"
          className="ww-customize-link"
          data-testid="page-mine"
          onClick={() => ui.leaving(() => toolbar.audience.choose(mine.value))}
        >
          {labels.seeMine}
        </Button>
      )}
    </div>
  );
}
