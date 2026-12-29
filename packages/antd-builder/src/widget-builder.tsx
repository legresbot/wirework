/**
 * ADD A WIDGET — render-only (logic in use-widget-builder; doc/ADR/0026-customization-ux.md "Adding a widget"). Where a
 * host adds widgets while a page is changed it gives `onClose`, and a widget is added in the DIALOG beside its place
 * (add-widget-dialog.tsx). Without it — a page that is there to add widgets — it is a CARD of the page, two steps read
 * top to bottom: **1 · Choose a widget** — a catalog searched or shown whole, each card a live
 * preview under the widget's name in plain words, CLOSED AT ONCE by a pick —, then **2 · Set it up** — the chosen widget as a card with
 * Change, and the form in plain sections. At the foot, **Add to page**: while it cannot be pressed the line beside
 * it says what is still needed (and is its description), a lock is an alert at the top in words, and an added
 * widget is confirmed in a toast.
 */
import { useId } from "react";
import { CheckCircleOutlined, PlusOutlined, SwapOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Flex, Form, message, Tag, Typography } from "antd";
import type { Store, WidgetBindings } from "@wirework/schema";
import type {
  ActionRegistry,
  AppearanceRegistry,
  ContractRegistry,
  PredicateRegistry,
  WidgetRegistry,
} from "@wirework/engine";
import { useWidgetBuilder, type AddLock, type WidgetSettings } from "@wirework/builder";
import { WidgetPreview } from "@wirework/react";
import { AddWidgetDialog } from "./add-widget-dialog";
import type { WidgetAsked } from "./use-add-dialog";
import { WidgetForm } from "./widget-form";
import { WidgetPalette } from "./widget-palette";
import { useAskedFocus, usePickFocus } from "./use-pick-focus";
import { DEFAULT_ADD_LOCK_TEXTS, stillNeeded, TOAST, widgetTitle } from "./widget-words";

export interface WidgetBuilderProps {
  registry: WidgetRegistry;
  contracts: ContractRegistry;
  store: Store;
  actions: ActionRegistry;
  /** The checks a condition may pick (doc/ADR/0008-conditions.md); the standard ones alone when absent. */
  predicates?: PredicateRegistry | undefined;
  /** The animations a conditional widget may pick; the standard ones alone when absent. */
  appearances?: AppearanceRegistry | undefined;
  /** The page widgets are added to — where the input ports' suggested paths start. */
  page: string;
  /** Why Add is not offered right now (an open page edit, a user's own view); undefined when it is. */
  addLock?: AddLock | undefined;
  /** The words for the lock codes; the defaults are English. */
  lockTexts?: Partial<Record<AddLock, string>> | undefined;
  /** Takes the widget; answering `false`, it did not go in, and the form stays. */
  onAdd: (widgetType: string, bindings: WidgetBindings, settings: WidgetSettings) => unknown;
  /** Told whether a widget is chosen and not on the page yet: `usePageEditing().setUnplaced`, where the form goes with the edit. */
  onSetUp?: ((settingUp: boolean) => void) | undefined;
  /**
   * Given while somebody ASKED for a widget — "Add a widget" in the strip of an open edit, "A new widget…" at a place of
   * the page (`PageView`'s `onNewWidget`) —, a new object each time. The dialog is open while it is there; the card
   * opens its catalog and takes the keyboard's focus. What is added is said to wait for Save.
   */
  asked?: WidgetAsked | undefined;
  /**
   * Given, widgets are added in the DIALOG, which is there while one is `asked` for: told when it closes. Keep this
   * mounted for as long as the page is changed: it says that a widget was added when the dialog has gone.
   */
  onClose?: (() => void) | undefined;
  /** Where the widget goes, as the layout engine names it (`usePageEditing().spotFor`): said in the dialog. */
  spot?: string | undefined;
}

/** A step's title: a heading a screen reader's heading keys find, under the card's own. */
function StepTitle({ id, children }: { id: string; children: string }) {
  return (
    <Typography.Title level={5} id={id} className="ww-add-step-title">
      {children}
    </Typography.Title>
  );
}

export function WidgetBuilder({
  registry,
  contracts,
  store,
  actions,
  predicates,
  appearances,
  page,
  addLock,
  lockTexts,
  onAdd,
  onSetUp,
  asked,
  onClose,
  spot,
}: WidgetBuilderProps) {
  const builder = useWidgetBuilder({
    registry,
    contracts,
    store,
    actions,
    predicates,
    appearances,
    page,
    onAdd,
    addLock,
    onSetUp,
    closed: onClose !== undefined && asked === undefined,
    titleOf: widgetTitle,
  });
  const { widgetType, selectWidget, form, search, addDisabled } = builder;
  const [toast, toastHolder] = message.useMessage();
  const { chosenRef, pick } = usePickFocus(selectWidget);
  const cardRef = useAskedFocus(
    onClose === undefined ? asked : undefined,
    widgetType === "" ? search.browse : undefined,
  );
  const titleId = useId();
  const chooseId = useId();
  const setupId = useId();
  const neededId = useId();
  const lockId = useId();
  const lockText = addLock === undefined ? undefined : (lockTexts?.[addLock] ?? DEFAULT_ADD_LOCK_TEXTS[addLock]);
  const chosen = widgetType === "" ? undefined : registry.get(widgetType);
  const title = widgetTitle(widgetType);
  /** Why Add cannot be pressed, in one line — the first thing to do about it; the lock says its own. */
  const needed =
    addLock !== undefined ? undefined : chosen === undefined ? "Choose a widget first." : stillNeeded(form.missing);

  /** Adds it, and says whether it went in. */
  const add = (): boolean => {
    if (!builder.add()) {
      void toast.error({ content: "Not added: this page cannot be changed now.", className: TOAST });
      return false;
    }
    const kept = asked === undefined ? "" : ". It is kept when you save";
    void toast.success({ content: `Added “${title}” to the page${kept}`, className: TOAST });
    return true;
  };

  if (onClose !== undefined) {
    return (
      <>
        {toastHolder}
        {asked === undefined ? null : (
          <AddWidgetDialog
            builder={builder}
            store={store}
            asked={asked}
            onAdd={add}
            onClose={onClose}
            spot={spot}
            lockText={lockText}
          />
        )}
      </>
    );
  }

  return (
    <Card
      ref={cardRef}
      tabIndex={-1}
      role="region"
      aria-labelledby={titleId}
      size="small"
      className="ww-builder ww-add"
      data-testid="widget-builder"
      title={
        <Typography.Title level={4} id={titleId} className="ww-add-title">
          Add a widget
        </Typography.Title>
      }
    >
      {toastHolder}
      <Form layout="vertical" component="div" size="small">
        <Flex vertical gap="middle">
          {lockText === undefined ? null : (
            <Alert id={lockId} type="info" showIcon data-testid="add-widget-locked" title={lockText} />
          )}

          <section className="ww-add-step" aria-labelledby={chooseId}>
            <StepTitle id={chooseId}>1 · Choose a widget</StepTitle>
            <WidgetPalette search={search} selected={widgetType} onSelect={pick} />
          </section>

          <section className="ww-add-step" aria-labelledby={setupId}>
            <StepTitle id={setupId}>2 · Set it up</StepTitle>
            {chosen === undefined ? (
              <span className="ww-add-quiet" data-testid="widget-setup-empty">
                Choose a widget above — what it needs is asked here.
              </span>
            ) : (
              <>
                {/* The widget chosen, as a card: what it is, what it looks like — and the way to choose another. It
                    takes the focus at a pick: the catalog closed, and the picked card with it. */}
                <Card
                  ref={chosenRef}
                  tabIndex={-1}
                  size="small"
                  className="ww-add-chosen"
                  data-testid="widget-selected"
                  data-widget={widgetType}
                >
                  <Flex gap="middle" align="center" wrap>
                    <WidgetPreview definition={chosen} width={120} height={55} scale={0.6} />
                    <Flex vertical gap={2} className="ww-add-chosen-text">
                      <span>
                        <CheckCircleOutlined className="ww-add-chosen-icon" /> <strong>{title}</strong>{" "}
                        <Typography.Text code>{widgetType}</Typography.Text>{" "}
                        {chosen.kind === undefined || chosen.kind === widgetType ? null : <Tag>{chosen.kind}</Tag>}
                      </span>
                      {chosen.description ? <span className="ww-add-quiet">{chosen.description}</span> : null}
                    </Flex>
                    <Button icon={<SwapOutlined />} data-testid="widget-change" onClick={search.browse}>
                      Change
                    </Button>
                  </Flex>
                </Card>
                <WidgetForm form={form} />
              </>
            )}
          </section>

          {/* The foot: what is still needed — always there, so a change of it is announced — and Add, which it
              describes: a disabled button takes no focus, so its reason must be its description. */}
          <Flex gap="small" align="center" justify="end" wrap className="ww-add-footer">
            <span id={neededId} className="ww-add-quiet" data-testid="add-widget-missing" aria-live="polite">
              {needed ?? ""}
            </span>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              data-testid="add-widget"
              disabled={addDisabled}
              // Its reason: the lock, when there is one — else what is still needed.
              aria-describedby={lockText === undefined ? neededId : lockId}
              onClick={add}
            >
              Add to page
            </Button>
          </Flex>
        </Flex>
      </Form>
    </Card>
  );
}
