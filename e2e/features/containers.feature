Feature: Containers — a card that holds other widgets
  A card is a widget whose template holds a LAYOUT of its own: the cells
  inside sit on a grid of their own, stored with the card, so a page with
  cards is still one page. The widgets inside read the store, emit and
  react exactly as on the page; a card's content is edited where a page is
  edited — the builder shows it as the page, with the way back above it,
  in the same edit.
  (doc/ADR/0009-containers.md)

  Scenario: The settings page keeps its controls in a card, and they work inside it
    Given I open the "settings" page
    # The banner strip's eight, then the title, the card and the two echoes: the five controls inside the card are
    # the card's cells, not the page's.
    Then the page has 12 cells
    And the container "card-preferences" holds the cells "input-name, select-page-size, checkbox-auto-refresh, number-refresh-seconds, date-report-day"
    When I type "Sergey" into the input
    Then the input is valid
    And the state JSON contains '"displayName": "Sergey"'
    When I tick the checkbox
    Then the state JSON contains '"autoRefresh": true'

  Scenario: A view with a card in it shares as one layout, the card's content being the page's
    Given I open the "settings" page
    And the server has had time to answer
    When I share the view
    Then the shared view JSON contains '"id": "card-preferences"'
    And the shared view JSON does not contain '"input-name"'

  Scenario: The containers have live previews in the palette
    Given I open the "builder" page
    When I open the widget palette
    Then the preview of "antd-card" reads "Card"
    And the preview of "antd-tabs" reads "Runs"
    And the preview of "antd-collapse" reads "Details"

  Scenario: The builder adds a card, which opens at once to be filled, and comes back to it through "Edit content"
    Given I open the "builder" page
    When I choose the "antd-card" widget
    And I set the setting "title" to "Controls"
    And I add the widget
    # A placed container OPENS: its empty layout is the page, so the next widgets go inside it. Its cell
    # on the page is twice the usual height — a layout needs the room.
    Then the breadcrumb reads "Builder › Controls"
    And the page mode is "view"
    And the page has 0 cells
    And the state JSON contains '"h": 4'
    When I choose the "antd-label" widget
    And I set the setting "text" to "Inside"
    And I add the widget
    Then the page has 1 cell
    And the cell "custom-2" reads "Inside"
    When I follow the breadcrumb "Builder"
    Then there is no breadcrumb
    And the page has 1 cell
    And the container "custom-1" holds the cells "custom-2"
    And the cell "custom-2" reads "Inside"
    # Back in later: "Edit content" goes on with the edit; Add waits for Save, as on the builder's page being
    # edited. Save leaves one inside here, where widgets are added with no edit open.
    When I edit the page
    And I edit the content of the cell "custom-1"
    Then the breadcrumb reads "Builder › Controls"
    And the page mode is "editing"
    And the page has 1 cell
    And adding widgets waits for the page edit to end
    When I save the page
    And I choose the "antd-label" widget
    And I set the setting "text" to "Second"
    And I add the widget
    Then the page has 2 cells
    And the cell "custom-3" reads "Second"

  Scenario: A card on a demo page opens its content in edit mode, where the widgets inside move and resize
    Given I open the "settings" page
    And the server has had time to answer
    When I disable the user overlay
    And I edit the page
    And I edit the content of the cell "card-preferences"
    Then the breadcrumb reads "Settings › Preferences"
    And the page mode is "editing"
    And the page has 5 cells
    And the cell "select-page-size" is placed at x 6 y 0 w 3 h 2
    When I widen the cell "select-page-size" by 1 column
    Then the cell "select-page-size" is placed at x 6 y 0 w 4 h 2
    # Saved, the whole page is shown.
    When I save the page
    Then there is no breadcrumb
    And the page has 12 cells
    And the cell "select-page-size" is placed at x 6 y 0 w 4 h 2

  Scenario: What is inside a card is the same in every version for everyone, so there a change is saved and makes no new version
    Given I open the "settings" page
    And the server has had time to answer
    When I disable the user overlay
    And I edit the page
    And I edit the content of the cell "card-preferences"
    And I widen the cell "select-page-size" by 1 column
    Then "Save as a new version…" behind the arrow beside Save is locked: "What is inside a card is the same in every version for everyone. Use Save."
    And the view action "Save as" is locked: "What is inside a card is the same in every version for everyone. Use Save."
    And the edit banner counts 1 change
    # Back on the page the change inside is still in the edit.
    When I go back with the button "Back to Settings"
    Then "Save as a new version…" behind the arrow beside Save is locked: "You changed what is inside a card. That is the same in every version for everyone. Use Save."
    When I save the page
    Then a toast says "Saved. This is now everyone's page."
    And the cell "select-page-size" is placed at x 6 y 0 w 4 h 2

  Scenario: What is inside a card I have just made is in no other version, so a change there makes a new one, and the old one is as it was
    Given I open the "settings" page
    And the server has had time to answer
    When I disable the user overlay
    And I edit the page
    And I wrap the cell "echo-demo" in a card
    And I edit the content of the cell "custom-1"
    And I remove the cell "echo-demo"
    And I go back with the button "Back to Settings"
    And I choose "Save as a new version…" behind the arrow beside Save
    And I type the name "short" and press Enter
    # The version everybody has is as it was.
    Then there is no edit banner
    And the page has 12 cells
    And the cell "echo-demo" shows its widget
    When I enable the user overlay
    And I choose the view "short"
    Then the page has 12 cells
    And the container "custom-1" is empty

  Scenario: Inside a card, what I changed there and on the page is kept as a new version, and the page is shown with it
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I edit the content of the cell "card-preferences"
    And I remove the cell "date-report-day"
    And I choose "Save as a new version…" behind the arrow beside Save
    And I press Escape in the dialog
    Then the breadcrumb reads "Settings › Preferences"
    And the edit banner counts 2 changes
    When I choose "Save as a new version…" behind the arrow beside Save
    And I type the name "short" and press Enter
    Then a toast confirms "Saved the version “short”"
    And there is no breadcrumb
    And there is no edit banner
    And the page uses the "short" view, which is "Only yours"
    And the page has 11 cells
    And the container "card-preferences" holds the cells "input-name, select-page-size, checkbox-auto-refresh, number-refresh-seconds"
    When I choose the view "default"
    Then the page has 12 cells
    And the container "card-preferences" holds the cells "input-name, select-page-size, checkbox-auto-refresh, number-refresh-seconds, date-report-day"

  Scenario: On a demo page an admin adds a widget inside a card, in edit mode — a QA editing the same card has no palette
    Given I open the "settings" page
    And the server has had time to answer
    When I disable the user overlay
    And I edit the page
    And I edit the content of the cell "card-preferences"
    Then the page mode is "editing"
    And widgets cannot be added to the page
    When I follow the breadcrumb "Settings"
    And I sign in as "admin"
    And the server has had time to answer
    # Inside a card widgets are added to the shared page: the admin edits for everyone.
    And I edit for everyone
    And I edit the page
    And I edit the content of the cell "card-preferences"
    And I ask to add a widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "Added by the admin"
    And I add the widget
    Then the page has 6 cells
    And the page mode is "editing"
    And the cell "custom-1" reads "Added by the admin"
    # A change of the edit like any other: kept with Save. Out of edit mode the palette is gone.
    And the edit banner counts 1 change
    When I save the page
    Then widgets cannot be added to the page
    And the page has 12 cells
    And the container "card-preferences" holds the cells "input-name, select-page-size, checkbox-auto-refresh, number-refresh-seconds, date-report-day, custom-1"

  Scenario: The page and what is inside its cards is one edit — in and out saves nothing, and Save once keeps all of it
    Given I open the "flexlayout" page
    And the server has had time to answer
    When I edit the page
    And I remove the cell "card-counter"
    And I edit the content of the cell "card-profile"
    Then the breadcrumb reads "FlexLayout › Profile in flex rows"
    And the edit banner says "You are changing what is inside “Profile in flex rows” for yourself."
    And the edit banner counts 1 change
    When I set the flex classes of the cell "label-greeting" to "w-full order-first"
    Then the edit banner counts 2 changes
    When I go back with the button "Back to FlexLayout"
    Then there is no breadcrumb
    And the page has 2 cells
    And the edit banner counts 2 changes
    And the button that leads into the cell "card-profile" holds the keyboard's focus
    # Undo leads to where the change was made; so does Redo.
    When I press Undo
    Then the breadcrumb reads "FlexLayout › Profile in flex rows"
    And the cell "label-greeting" has the flex classes "w-full"
    When I press Undo
    Then there is no breadcrumb
    And the page has 3 cells
    And the edit banner counts no changes
    When I press Redo
    And I press Redo
    Then the breadcrumb reads "FlexLayout › Profile in flex rows"
    And the cell "label-greeting" has the flex classes "w-full order-first"
    When I save the page
    Then a toast says "Saved. Only you see the page like this."
    And there is no breadcrumb
    And the page has 2 cells
    And the cell "label-greeting" has the flex classes "w-full order-first"
    And the state editor "page" contains '"saved": 1'

  Scenario: The way back stays in sight to the end of the page, in a card inside a card too
    Given I open the "settings" page
    And the server has had time to answer
    When I disable the user overlay
    And I edit the page
    And I edit the content of the cell "card-preferences"
    Then the way back holds the keyboard's focus
    When I wrap the cell "date-report-day" in a card
    And I edit the content of the cell "custom-1"
    Then the breadcrumb reads "Settings › Preferences › Card 1"
    When I scroll to the end of the page
    Then the button "Back to Preferences" is in the window
    And the line of the way back stands right under the bar
    # The strip is scrolled away, so the line says what waits to be saved.
    And the line of the way back counts 1 change
    When the browser window is 390 pixels wide
    And I scroll to the end of the page
    Then the button "Back to Preferences" is in the window
    And the line of the way back stands right under the bar
    When I follow the breadcrumb "Settings"
    Then there is no breadcrumb
    And the container "custom-1" holds the cells "date-report-day"

  Scenario: Going up the page with the keyboard, nothing that has the focus is behind the line of the way back
    Given I open the "settings" page
    And the server has had time to answer
    When I edit the page
    And I edit the content of the cell "card-preferences"
    # As tall as this, the strip's buttons come to be behind the line when the page is only scrolled to them.
    And the browser window is 500 pixels tall
    And I scroll to the end of the page
    Then nothing has the focus behind the line of the way back, going up the page with the keyboard

  Scenario: The browser's Back leads out of a card, one level at a time, and Forward in again
    Given I open the "pagination" page
    When I switch to the "settings" page
    And the server has had time to answer
    And I disable the user overlay
    And I edit the page
    And I edit the content of the cell "card-preferences"
    And I wrap the cell "date-report-day" in a card
    And I edit the content of the cell "custom-1"
    And I go back in the browser
    Then the breadcrumb reads "Settings › Preferences"
    When I go back in the browser
    Then there is no breadcrumb
    And the button that leads into the cell "card-preferences" holds the keyboard's focus
    And the edit banner counts 1 change
    When I go forward in the browser
    Then the breadcrumb reads "Settings › Preferences"
    # The page's own way up is the same step: the next Back is the page's.
    When I go back with the button "Back to Settings"
    Then there is no breadcrumb
    When I go back in the browser
    Then I am asked "Discard 1 unsaved change inside “Preferences”?" before anything is lost
    When I keep editing
    Then the "settings" page is shown
    And the edit banner counts 1 change
    When I edit the content of the cell "card-preferences"
    And I go back in the browser
    Then there is no breadcrumb
    When I go back in the browser
    And I discard the changes
    Then the "pagination" page is shown

  Scenario: Saved inside a card, or loaded again there, the browser's Back leads to the page before
    Given I open the "pagination" page
    When I switch to the "settings" page
    And the server has had time to answer
    And I edit the page
    And I edit the content of the cell "card-preferences"
    And I remove the cell "date-report-day"
    And I save the page
    Then there is no breadcrumb
    # Nothing is edited any more, so there is nothing inside to go back to.
    When I go forward in the browser
    Then there is no breadcrumb
    And the page mode is "view"
    When I edit the page
    And I edit the content of the cell "card-preferences"
    And I reload the page
    Then there is no breadcrumb
    And the page mode is "view"
    And the page has 12 cells
    When I go back in the browser
    Then the "pagination" page is shown

  Scenario: The browser's Back stays with a text that has a mistake, and says why
    Given I open the "flexlayout" page
    And the server has had time to answer
    When I edit the page
    And I edit the content of the cell "card-profile"
    And I show the page's structure again
    And I write "{" as the structure
    And I go back in the browser
    Then a toast says "The text has a mistake. Correct it, or undo it, before you go on."
    And the breadcrumb reads "FlexLayout › Profile in flex rows"
    When I press Undo
    And I go back in the browser
    Then there is no breadcrumb
    And the page's structure is shown in the page's place

  Scenario: With the user overlay on, a card's content is edited into the user's own view — layout and widgets inside — and the shared page is untouched
    Given I open the "flexlayout" page
    And the server has had time to answer
    When I edit the page
    And I edit the content of the cell "card-profile"
    Then the breadcrumb reads "FlexLayout › Profile in flex rows"
    And the page mode is "editing"
    And the page has 3 rows
    # The greeting joins the row of the name field; the user's copy of the card's layout holds it.
    When I drop the cell "label-greeting" after the cell "switch-profile-refresh"
    Then the page has 2 rows
    And row 2 holds the cells "input-profile-name, switch-profile-refresh, label-greeting"
    When I set the flex classes of the cell "label-greeting" to "w-full order-first"
    # A widget inside is customised under the card's key as well: its settings, never its wiring.
    And I edit the cell "label-greeting"
    And I set the setting "text" to "Nobody yet"
    And I save the widget
    And I save the page
    Then the state JSON contains '"card-profile/label-greeting"'
    And the page layout uses the "flexlayout" engine
    # The DOM order is the user's layout (the greeting in the second row); order-first only draws it first.
    And the container "card-profile" holds the cells "button-name-alice, button-name-bob, button-name-clear, input-profile-name, switch-profile-refresh, label-greeting"
    And the cell "label-greeting" has the flex classes "w-full order-first"
    And the cell "label-greeting" reads "Nobody yet"
    # The shared page is as it was: without the overlay the card shows its own layout and text.
    When I disable the user overlay
    Then the cell "label-greeting" has the flex classes "w-full"
    And the cell "label-greeting" reads "Type a name to be greeted"
    And the cell "label-greeting" sits below the cell "input-profile-name"
    When I enable the user overlay
    Then the cell "label-greeting" has the flex classes "w-full order-first"

  Scenario: A view holds the layouts inside its cards — Save as keeps what was changed, another view shows the cards as they were, and a card resets to the original
    Given I open the "flexlayout" page
    And the server has had time to answer
    When I edit the page
    And I edit the content of the cell "card-profile"
    And I set the flex classes of the cell "label-greeting" to "w-full order-first"
    # Save as with the change still pending: the new view takes it, nothing is lost.
    And I save the view as "mine"
    Then there is no breadcrumb
    And the page uses the "mine" view, which is "Only yours"
    And the cell "label-greeting" has the flex classes "w-full order-first"
    # The card's layout belongs to the view: the prebuilt one shows the card as it was, mine as I left it.
    When I choose the view "default"
    Then the cell "label-greeting" has the flex classes "w-full"
    When I choose the view "mine"
    Then the cell "label-greeting" has the flex classes "w-full order-first"
    # Every card has "Reset to original" in edit mode; it has something to do only where the view holds a layout of its own.
    When I edit the page
    Then the content of the cell "card-profile" can be reset to the original
    And the content of the cell "card-counter" is the original
    When I reset the content of the cell "card-profile" to the original
    And I save the page
    Then the cell "label-greeting" has the flex classes "w-full"
    And the page uses the "mine" view, which is "Only yours"

  Scenario: A shared view carries the layouts inside its cards — a colleague who imports it sees the cards as they were left
    Given I open the "flexlayout" page
    And the server has had time to answer
    When I edit the page
    And I edit the content of the cell "card-profile"
    And I set the flex classes of the cell "label-greeting" to "w-full order-first"
    And I save the page
    Then the page uses the "my-own" view, which is "Only yours"
    When I share the view
    # The file holds the page's layout and, under the card's name, the layout I gave the card.
    Then the shared view JSON contains '"card-profile"'
    And the shared view JSON contains 'w-full order-first'
    When I keep the shared view
    # A colleague's browser: nothing of mine is in it, and the card is as the team made it.
    And I open the "flexlayout" page
    And the server has had time to answer
    Then the cell "label-greeting" has the flex classes "w-full"
    # A view made for everyone has no layouts of its own inside cards: the file is not imported there, and says why.
    When I disable the user overlay
    And I import the kept view as "for-everyone"
    Then the view panel says "has its own layouts inside card-profile"
    When I press Escape in the import dialog
    And I enable the user overlay
    And I import the kept view as "from-a-colleague"
    Then a toast confirms "Imported the version “from-a-colleague”"
    And the page uses the "from-a-colleague" view, which is "Only yours"
    And the cell "label-greeting" has the flex classes "w-full order-first"
    # The card's layout came with the VIEW: the team's own shows the card as it was.
    When I choose the view "default"
    Then the cell "label-greeting" has the flex classes "w-full"

  Scenario: A card's content may run on another layout engine, chosen while it is empty
    Given I open the "builder" page
    When I choose the "antd-card" widget
    And I add the widget
    # A card with no title goes by its kind.
    Then the breadcrumb reads "Builder › Card 1"
    And the page layout uses the "react-grid-layout" engine
    # The engine of the layout inside is a choice until its first widget, as a page's is.
    When I select the "gridstack" layout engine
    Then the page layout uses the "gridstack" engine
    When I choose the "antd-label" widget
    And I set the setting "text" to "On gridstack"
    And I add the widget
    Then the engine is locked as "gridstack"
    And the cell "custom-2" reads "On gridstack"
    When I follow the breadcrumb "Builder"
    Then the page layout uses the "react-grid-layout" engine
    And the container "custom-1" holds the cells "custom-2"
    And the cell "custom-2" reads "On gridstack"

  Scenario: The widgets inside a card are moved and resized where its content is the page
    Given I open the "builder" page
    When I choose the "antd-card" widget
    And I set the setting "title" to "Controls"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "First"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "Second"
    And I add the widget
    Then the breadcrumb reads "Builder › Controls"
    And the cell "custom-3" is placed at x 0 y 2 w 12 h 2
    # Inside the card the layout is the page: an edit gives its cells the same handles as any page's.
    When I edit the page
    And I drag the cell "custom-3" onto the cell "custom-2"
    Then the cell "custom-3" is placed at x 0 y 0 w 12 h 2
    When I save the page
    Then the cell "custom-3" is placed at x 0 y 0 w 12 h 2
    And the cell "custom-2" is placed at x 0 y 2 w 12 h 2
    When I follow the breadcrumb "Builder"
    # The card still lists its cells in template order; the move changed their places on the grid, not the list.
    Then the container "custom-1" holds the cells "custom-2, custom-3"

  Scenario: Tabs are named and added in the form, each with a layout of its own
    Given I open the "builder" page
    When I choose the "antd-tabs" widget
    # The form starts from the contract's default: one tab, to be named.
    Then the setting "tabs" has 1 entry
    When I name entry 1 of the setting "tabs" "Runs"
    And I add an entry to the setting "tabs"
    And I name entry 2 of the setting "tabs" "History"
    And I add the widget
    # A placed tabs widget opens on its first tab's layout; the tab's key is made from its label.
    Then the breadcrumb reads "Builder › Tabs 1: Runs"
    When I follow the breadcrumb "Builder"
    Then the cell "custom-1" has the tabs "Runs, History"
    And the state JSON contains '"key": "history"'
    # The editor adds a third tab and removes the first; the new tab gets an empty layout of its own on save.
    When I edit the page
    And I edit the cell "custom-1"
    Then the setting "tabs" has 2 entries
    When I add an entry to the setting "tabs"
    And I name entry 3 of the setting "tabs" "More"
    And I remove entry 1 of the setting "tabs"
    And I save the widget
    And I save the page
    Then the cell "custom-1" has the tabs "History, More"
    When I edit the page
    And I edit the layout "tabs.1.content" of the cell "custom-1"
    Then the breadcrumb reads "Builder › Tabs 1: More"
    And the page has 0 cells

  Scenario: A tab taken away would be gone in every version for everyone, with what is in it, so that makes no new one
    Given I open the "builder" page
    When I choose the "antd-tabs" widget
    And I name entry 1 of the setting "tabs" "Runs"
    And I add an entry to the setting "tabs"
    And I name entry 2 of the setting "tabs" "History"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "The latest runs"
    And I add the widget
    And I follow the breadcrumb "Builder"
    And I edit the page
    And I edit the cell "custom-1"
    And I remove entry 1 of the setting "tabs"
    And I save the widget
    Then "Save as a new version…" behind the arrow beside Save is locked: "You took a tab or a panel away. It would be gone in every version for everyone. Use Save."
    And the edit banner counts 1 change

  Scenario: Wrap in a card puts a placed widget into a new card, with its wiring intact
    Given I open the "builder" page
    When I choose the "antd-counter" widget
    And I set the "input" port "value" to "demo.custom"
    And I add the widget
    And I edit the page
    And I wrap the cell "custom-1" in a card
    Then there are at least 1 pending change
    When I save the page
    Then the page has 1 cell
    And the container "custom-2" holds the cells "custom-1"
    When I click the counter 2 times
    Then the state JSON contains '"custom": 2'
