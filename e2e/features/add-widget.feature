Feature: Adding a widget — choose it, set it up, add it, with nothing left to guess
  The builder's card reads top to bottom: 1 · Choose a widget (a catalog of
  live previews under names in plain words), then 2 · Set it up (the chosen
  widget as a card with Change, and the form in plain sections — Settings,
  the data it reads, what happens when it…, when it shows). At the foot,
  Add to page: while it cannot be pressed it says what is still needed; a
  lock is said at the top; an added widget is confirmed in a toast.
  On a page of the application the same is a dialog beside the place the
  widget goes to: which one, the one or two things that make it useful, Add —
  and everything else under More options, in steps that can be left out. A
  placed widget is set up in the same dialog. (doc/ADR/0026-customization-ux.md)

  Scenario: Before a widget is chosen, Add says what to do first
    Given I open the "builder" page
    Then adding a widget first needs one to be chosen

  Scenario: The catalog names every widget in plain words
    Given I open the "builder" page
    When I show the widget list
    Then the catalog names "antd-infinite-table" "Infinite table"
    And the catalog names "antd-label" "Label"
    And the catalog names "status-badge" "Status badge"

  Scenario: A chosen widget is shown as step two, and Add says what it still needs
    Given I open the "builder" page
    When I choose the "antd-label" widget
    Then the chosen widget is "Label", "antd-label"
    And adding the widget still needs "“Text”"
    When I set the setting "text" to "Hello"
    Then the add widget button is enabled

  Scenario: A required reaction is named as what is still needed
    Given I open the "builder" page
    When I choose the "antd-refresher" widget
    Then adding the widget still needs "what happens when it asks to refresh"
    When I set the reaction for "refresh" to call "log-event"
    Then the add widget button is enabled

  Scenario: An added widget is confirmed, and the card starts over for the next one
    Given I open the "builder" page
    When I choose the "antd-label" widget
    And I set the setting "text" to "Hello"
    And I add the widget
    Then a toast says "Added “Label” to the page"
    And the page has 1 cell
    And adding a widget first needs one to be chosen

  Scenario: Change opens the catalog again, and another widget takes the chosen one's place
    Given I open the "builder" page
    When I choose the "antd-label" widget
    And I change the chosen widget
    And I choose the "antd-echo" widget
    Then the chosen widget is "Echo", "antd-echo"

  Scenario: Change opens the whole catalog again after a widget was found by a search
    Given I open the "builder" page
    When I search the palette for "label"
    And I choose the "antd-label" widget
    And I change the chosen widget
    Then the widget catalog is open
    And the widget search is empty
    When I choose the "antd-echo" widget
    Then the chosen widget is "Echo", "antd-echo"

  Scenario: The widget editor says what it still needs before it can save
    Given I open the "builder" page
    When I choose the "antd-label" widget
    And I set the setting "text" to "before"
    And I add the widget
    And I edit the page
    And I edit the cell "custom-1"
    And I set the setting "text" to ""
    Then saving the widget still needs "“Text”"

  Scenario: While the layout is edited, adding waits — and says so at the top, in words
    Given I open the "builder" page
    When I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I edit the page
    Then adding widgets waits for the page edit to end

  Scenario: regression: A new widget goes into the slot that was pressed, asks two things, and is one change
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I add a row below row 1
    And I press the slot row 2 column 2
    And I choose "A new widget…" from the list
    Then the dialog says that the widget goes into "row 2, column 2"
    When I choose the "antd-button" widget
    Then the dialog asks for "Label, When it is pressed"
    When I set the setting "label" to "Open the report"
    Then the picture in the dialog reads "Open the report"
    When I choose the action "log-event" for "clicked"
    And I add the widget
    Then the dialog to add a widget is closed
    And a toast says "Added “Button” to the page. It is kept when you save"
    And the cell "custom-1" fills the slots "2-2/2-2"
    And the edit banner counts 2 changes
    When I press Undo
    Then the edit banner counts 1 change
    And the page has 10 cells
    When I press Redo
    And I save the page
    Then the cell "custom-1" fills the slots "2-2/2-2"
    And the cell "custom-1" reads "Open the report"

  Scenario: regression: With several empty areas a new widget goes into the one it was asked for in, not into the last one drawn
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I add a row below row 1
    And I add a row below row 2
    And I draw an area from the slot row 2 column 1 to the slot row 3 column 1
    And I close the list with Escape
    And I draw an area from the slot row 2 column 2 to the slot row 3 column 3
    And I close the list with Escape
    And I ask what can go into the empty area 1
    And I choose "A new widget…" from the list
    Then the dialog says that the widget goes into "Empty area 1"
    When I choose the "antd-label" widget
    And I set the setting "text" to "Left"
    And I add the widget
    Then the cell "custom-1" fills the slots "2-1/3-1"
    And the empty area 2 fills the slots "2-2/3-3"

  Scenario: A button is added into a chosen area with the keyboard alone
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I add a row below row 1
    And I go to the slot row 2 column 2 with the keyboard
    And I press the keys "Shift+ArrowRight, Enter"
    # The list's first line: a new widget.
    And I press the keys "Enter"
    Then the keyboard is in the field "Search widgets"
    When I type "button" with the keyboard
    And I press the keys "Enter"
    Then the keyboard is in the field "Label"
    When I type "Open the report" with the keyboard
    # What happens when it is pressed: an action, found by its name.
    And I press the keys "Tab"
    And I type "log" with the keyboard
    And I press the keys "Enter"
    And I go on with Tab to "Add" in the dialog
    And I press the keys "Enter"
    Then the dialog to add a widget is closed
    And the cell "custom-1" fills the slots "2-2/2-3"
    And the keyboard is on the button "Edit: Open the report" of the page

  Scenario: regression: Closing asks before what was typed is lost, and gives the keyboard back to where it was
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I ask to add a widget
    And I press the keys "Escape"
    Then the dialog to add a widget is closed
    And the keyboard is on the button "Add a widget" of the page
    # The page behind it is used while it is open; the keyboard is there then.
    When I ask to add a widget
    And I press the words of the edit banner
    And I press the keys "Escape"
    Then the dialog to add a widget is closed
    When I ask to add a widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "All runs"
    And I press the keys "Escape"
    Then I am asked whether to close without "adding the widget"
    When I answer "Go on"
    Then the setting "text" holds "All runs"
    When I press the keys "Escape"
    # The question has the keyboard on the answer that loses nothing.
    And I press the keys "Enter"
    Then the setting "text" holds "All runs"
    When I press the keys "Escape"
    And I answer "Close"
    Then the dialog to add a widget is closed
    And the keyboard is on the button "Add a widget" of the page
    And the edit banner counts no changes

  Scenario: regression: Going into a card asks before a widget that is set up is left out, and keeps it on No
    Given I open the "settings" page
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I ask to add a widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "All runs"
    And I edit the content of the cell "card-preferences"
    Then I am asked whether to leave the new widget out
    When I answer that with "Keep editing"
    Then the setting "text" holds "All runs"
    When I edit the content of the cell "card-preferences"
    And I answer that with "Leave it out"
    Then the dialog to add a widget is closed
    And the breadcrumb reads "Settings › Preferences"
    And the edit banner counts no changes

  Scenario: regression: While the page is shown as text the dialog is out of sight, and what was typed is kept
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I ask to add a widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "All runs"
    And I show the page's structure again
    Then the dialog is out of sight
    When I go back from the structure to the page
    Then the setting "text" holds "All runs"
    And the add widget button is enabled

  Scenario: regression: However much a widget asks, its dialog is whole in sight below the application's bar, wherever it is dragged
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I ask to add a widget
    And I choose the "antd-table" widget
    And I open "How it looks" under more options
    Then the whole dialog is in sight, below the application's bar
    When I drag the dialog by its title 600 pixels up
    Then the whole dialog is in sight, below the application's bar
    And the add widget button is enabled

  Scenario: regression: The dialog is as large the next time as it was made
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I ask to add a widget
    Then the dialog is 400 pixels wide
    When I pull the dialog's corner by 80 and -60 pixels
    Then the dialog is 480 pixels wide
    When I press the keys "Escape"
    And I reload the page
    And I sign in as "admin"
    And the server has had time to answer
    And I edit the page
    And I ask to add a widget
    Then the dialog is 480 pixels wide

  Scenario: regression: A widget whose text comes from the page's data is asked for that data, and says whom a change of it reaches
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I edit the cell "label-run-name"
    Then the dialog asks for "Text from the page's data"
    And the widget editor says "What the widget reads, what happens and when it shows change for everyone."
    # How it looks is the role's own.
    When I set the setting "tone" to "success"
    And I save the widget
    Then the edit banner counts 1 change

  Scenario: On a page of another layout the dialog says where a new widget goes in that
    Given I open the "flexlayout" page
    And I sign in as "admin"
    And the server has had time to answer
    When I edit the page
    And I ask to add a widget
    Then the dialog says that the widget goes into "the first group of tabs"
    When I choose the "antd-label" widget
    And I set the setting "text" to "One more"
    And I add the widget
    Then the cell "custom-1" reads "One more"
    And the edit banner counts 1 change

  Scenario: On a phone the dialog is a sheet from the bottom, and the page is seen above it
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    And I press the toggle button of the menu
    And I hold the page on a phone
    When I edit the page
    And I ask to add a widget
    Then the dialog is a sheet at the foot of the window, as wide as that
    When I choose the "antd-label" widget
    And I set the setting "text" to "From the phone"
    And I open "When it shows" under more options
    Then the dialog is a sheet at the foot of the window, as wide as that
    When I add the widget
    Then the edit banner counts 1 change
