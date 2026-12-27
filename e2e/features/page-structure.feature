Feature: The page's structure as text — what "Customize for me" opens on
  A change of a page begins on the page's current structure: its layout as
  JSON, in an editor where the page was. It is there to read, to copy — for a
  colleague, a ticket, an AI assistant — and to change. Beside it stand the
  page's widgets by their names, to hide and to show again without reading
  the text. What differs from the saved layout is marked where it is, and
  "Compare side by side" shows the two beside each other. "Visual editor"
  shows the page itself, with what was changed in the text: there widgets are
  moved, resized, added and hidden, and their settings and what they read are
  changed; "Text editor" leads to the text again. Undo, Save and Discard are
  the edit's own. A text the page cannot take says why and is not saved.
  (doc/ADR/0033-page-structure-as-text.md)

  Scenario: The button "Visual editor" leads from the text to the page itself, and "Text editor" to the text again
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I press the button "Visual editor" in the edit banner
    Then the page is shown to be edited, and not its structure
    When I drag the cell "counter-main" onto the cell "label-main"
    Then the cell "counter-main" is placed at x 0 y 0 w 6 h 2
    And the edit banner counts unsaved changes
    When I press the button "Text editor" in the edit banner
    Then the page's structure is shown in the page's place

  Scenario: Beside the text a widget is hidden and found by its name, by somebody who reads no JSON
    Given I open the "settings" page
    When I open the page's structure with Customize
    Then the list beside the text calls the cell "label-main" "WIREWORK PLAYGROUND!!!"
    When I hide the cell "echo-demo" in the list
    # The widget itself, and the one below it, which moved up: one change of the person's.
    Then the structure marks 2 differences from the saved layout
    And the edit banner counts unsaved changes
    And the structure does not hold the cell "echo-demo"
    When I find the cell "echo-permissions" in the text
    Then the text shows the place of the cell "echo-permissions"
    When I go back from the structure to the page
    Then the page has 11 cells
    And the edit banner counts 1 change

  Scenario: A widget hidden and shown again is where it was — the text is word for word the same, also after a save
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I keep the structure
    And I hide the cell "echo-demo" in the list
    And I show the cell "echo-demo" again in the list
    Then the structure is the one I kept
    And the structure marks no change
    And the edit banner counts no changes
    When I hide the cell "echo-demo" in the list
    And I save the page
    Then the page has 11 cells
    When I open the page's structure with Customize
    And I show the cell "echo-demo" again in the list
    Then the structure is the one I kept

  Scenario: On flex rows, too, a widget shown again is in its row again
    Given I open the "builder" page
    When I select the "flex-rows" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "First"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "Second"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "Third"
    And I add the widget
    And I enable the user overlay
    And I open the page's structure with Customize
    And I keep the structure
    And I hide the cell "custom-2" in the list
    And I show the cell "custom-2" again in the list
    Then the structure is the one I kept
    When I hide the cell "custom-2" in the list
    And I save the page
    And I open the page's structure with Customize
    And I show the cell "custom-2" again in the list
    Then the structure is the one I kept

  Scenario: Undo first takes back what was typed — also a text that is broken — and then the change before it
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I hide the cell "echo-demo" in the list
    And I write "{ not json" as the structure
    Then the page cannot be saved
    And the list beside the text waits: "The text cannot be used as it is"
    When I press Undo
    Then the structure marks 2 differences from the saved layout
    And the structure does not hold the cell "echo-demo"
    When I press Undo
    Then the edit banner counts no changes
    And the structure holds the cell "echo-demo"
    When I press Redo
    Then the structure marks 2 differences from the saved layout
    And the edit banner counts unsaved changes

  Scenario: The text's own undo keys take back what was typed, never what the list did
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I hide the cell "echo-demo" in the list
    And I press the undo keys in the text
    Then the structure marks 2 differences from the saved layout
    And the structure does not hold the cell "echo-demo"

  Scenario: An empty page says that there is nothing to list yet
    Given I open the "builder" page
    When I open the page's structure with Customize
    Then the list beside the text says "There is nothing here yet."

  Scenario: A change opens on the page's structure, and the page to drag in is one press away
    Given I open the "settings" page
    When I open the page's structure with Customize
    Then the page's structure is shown in the page's place
    And the edit banner holds the keyboard's focus
    And the edit banner counts no changes
    And the structure holds the cell "echo-demo"
    When I go back from the structure to the page
    Then the page is shown to be edited, and not its structure
    And the edit banner counts no changes
    And the edit banner holds the keyboard's focus
    When I save the page
    Then there is no edit banner

  Scenario: What is changed in the text is on the page in the visual editor, and in the text again after that
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I take the cell "echo-demo" out of the structure
    Then the edit banner counts unsaved changes
    When I go back from the structure to the page
    Then the page has 11 cells
    And the edit banner counts unsaved changes
    When I show the page's structure again
    Then the structure does not hold the cell "echo-demo"

  Scenario: Saved from the text, the change is a view of the person's own
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I take the cell "echo-demo" out of the structure
    And I save the page
    Then the page has 11 cells
    And the page uses the "my-own" view, which is "Only yours"

  Scenario: Saved as a new view from the text, the view holds what was changed
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I take the cell "echo-demo" out of the structure
    And I save the view as "without-echo"
    Then the page uses the "without-echo" view, which is "Only yours"
    And the page has 11 cells
    And there is no edit banner

  Scenario: Discard asks first, and leaves the page as it was
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I take the cell "echo-demo" out of the structure
    And I cancel the page edit
    Then the page has 12 cells
    When I open the page's structure with Customize
    Then the structure holds the cell "echo-demo"

  Scenario: What I change in the text is marked where it is, and each change can be undone alone
    Given I open the "settings" page
    When I open the page's structure with Customize
    Then the structure marks no change
    When I take the cell "echo-counter" out of the structure
    And I make the cell "counter-main" 12 columns wide in the structure
    Then the structure marks 2 differences from the saved layout
    When I go to the next difference in the structure
    Then the structure marks '"w": 12,' as changed
    And the structure marks '"w": 6,' as removed
    And the structure marks '"id": "echo-counter",' as removed
    And the structure does not hold the cell "echo-counter"
    When I undo what was removed in the structure
    Then the structure marks 1 difference from the saved layout
    And the structure holds the cell "echo-counter"
    And the structure marks '"w": 12,' as changed
    When I take the last step in the structure back
    Then the structure marks 2 differences from the saved layout
    And the structure does not hold the cell "echo-counter"
    When I cancel the page edit
    And I open the page's structure with Customize
    Then the structure marks no change

  Scenario: What was removed can be selected where it stands, and from there Undo takes back what I did
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I take the cell "echo-counter" out of the structure
    And I go to the next difference in the structure
    And I select the removed line '"id": "echo-counter",' of the structure with three presses
    Then '"id": "echo-counter",' is selected
    And the structure does not hold the cell "echo-counter"
    When I press the removed line '"id": "echo-counter",' of the structure and take my last step back
    Then the structure marks no change
    And the structure holds the cell "echo-counter"

  Scenario: What I write after going to a difference stands there, not where I wrote before
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I make the cell "counter-main" 12 columns wide in the structure
    And I go to the next difference in the structure
    And I go on to the text with the Tab key and write "first"
    And I press on the line '"id": "counter-main",' of the structure
    And I go to the next difference in the structure
    And I go on to the text with the Tab key and write "then "
    Then the structure marks 'then first      "w": 12,' as changed
    And the structure marks 1 difference from the saved layout

  Scenario: The text stays where it is when the first thing in it is changed, and when nothing is changed any more
    Given I open the "settings" page
    And the browser window is 1500 pixels wide
    When I open the page's structure with Customize
    And I take note of where the text stands on the page
    And I make the cell "echo-permissions" 5 columns wide in the structure
    Then the structure marks 1 difference from the saved layout
    And the text stands where it stood on the page
    When the browser window is 1440 pixels wide
    And I go to the next difference in the structure
    And I take note of where the text stands on the page
    And I undo what was changed in the structure
    Then the structure marks no change
    And the text stands where it stood on the page

  Scenario: On the way to a difference only the text scrolls, also at its end, and the buttons stay where they are
    Given I open the "settings" page
    And the browser window is 1440 pixels wide
    And the browser window is 800 pixels tall
    When I open the page's structure with Customize
    And I go back from the structure to the page
    And I remove the cell "echo-permissions"
    And I scroll back to the top of the page
    And I show the page's structure again
    Then the window shows '"id": "echo-permissions",' in the structure, marked as removed
    And the page itself has not scrolled
    When I make the cell "label-main" 7 columns wide in the structure
    And I scroll back to the top of the page
    And I go to the next difference in the structure
    Then the window shows '"w": 7,' in the structure, marked as changed
    And the page itself has not scrolled
    When I go to the next difference in the structure
    Then the window shows '"id": "echo-permissions",' in the structure, marked as removed
    And the page itself has not scrolled

  Scenario: In a window that shows next to nothing of the text, going to a difference brings the whole of it
    Given I open the "settings" page
    And the browser window is 1440 pixels wide
    And the browser window is 560 pixels tall
    When I open the page's structure with Customize
    And I make the cell "echo-permissions" 5 columns wide in the structure
    And I scroll back to the top of the page
    And I go to the next difference in the structure
    Then the window shows '"w": 5,' in the structure, marked as changed
    And the window shows the whole structure, with the buttons above it

  Scenario: What I dragged on the page is marked in the text, against the layout as it was saved
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I go back from the structure to the page
    And I drag the cell "counter-main" onto the cell "label-main"
    Then the cell "counter-main" is placed at x 0 y 0 w 6 h 2
    When I show the page's structure again
    Then the structure marks '"y": 0,' as changed
    And the structure marks '"y": 1,' as removed
    When I save the page
    And I open the page's structure with Customize
    Then the structure marks no change

  Scenario: In a layout of panes the text marks the two sizes I changed, and pressing a tab that is in front changes nothing
    Given I open the "flexlayout" page
    When I open the page's structure with Customize
    And I go back from the structure to the page
    And I select the tab "Session"
    And I select the tab "Counter"
    Then the edit banner counts no changes
    When I pull the line between the panes 80 pixels to the right
    Then the edit banner counts 1 change
    When I show the page's structure again
    Then the structure marks 2 differences from the saved layout
    And the structure marks '"weight": 40,' as removed
    And the structure marks '"weight": 60,' as removed

  Scenario: Side by side I see the saved layout and my text, undo one change there, and pull the dialog to my size
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I take the cell "echo-counter" out of the structure
    And I make the cell "counter-main" 12 columns wide in the structure
    And I press the button "Compare side by side" in the edit banner
    Then the saved side of the comparison marks '"w": 6,' as changed
    And the text's side of the comparison marks '"w": 12,' as changed
    And the saved side of the comparison marks '"id": "echo-counter",' as removed
    When I pull the lower right corner of the comparison 200 pixels in and 150 up
    Then the comparison is 200 pixels narrower and 150 lower than before
    When I pull the lower right corner of the comparison 3000 pixels in and 3000 up
    Then the comparison is 480 pixels wide and 320 high
    When I undo what was removed in the comparison
    Then the structure marks 1 difference from the saved layout
    When I close the comparison with Escape
    Then the button "Compare side by side" in the edit banner holds the keyboard's focus
    And the structure holds the cell "echo-counter"
    When I go to the next difference in the structure
    Then the structure marks '"w": 12,' as changed

  Scenario: A text that is no JSON says so, is not saved, and is dropped only when I say so
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I write "{ not json" as the structure
    Then the structure's problem says "The text is not valid JSON"
    And the page cannot be saved
    When I go back from the structure to the page
    Then I am asked to discard what I changed in the text
    When I discard the text
    Then the page is shown to be edited, and not its structure
    And the edit banner holds the keyboard's focus
    And the page has 12 cells
    And the edit banner counts no changes

  Scenario: A word the layout has no place for is named, not lost
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I give the cell "echo-demo" the "class" "w-1/2" in the structure
    Then the structure's problem says ".class”, so it would be lost"
    And the page cannot be saved

  Scenario: A tab left without its cell is refused, and so is a layout the library cannot show
    Given I open the "flexlayout" page
    When I open the page's structure with Customize
    And I take the cell "card-counter" out of the structure
    Then the structure's problem says "has no cell"
    And the page cannot be saved
    When I put a "nonsense" node into the structure's tree
    Then the structure's problem says "the model is not one FlexLayout can show"
    And the page cannot be saved

  Scenario: Choosing a layout engine with a changed text asks first
    Given I open the "builder" page
    When I open the page's structure with Customize
    And I write "{ not json" as the structure
    And I try to select the "flex-rows" layout engine
    Then I am asked to discard the unsaved changes
    When I keep editing
    Then the page's structure is shown in the page's place
    And the page cannot be saved

  Scenario: Leaving the page by the menu with a changed text asks first
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I write "{ not json" as the structure
    And I press "pagination" in the menu
    Then I am asked to discard the unsaved changes
    When I keep editing
    Then the page's structure is shown in the page's place

  Scenario: In my own view the text cannot put another widget over what the page shows
    # doc/ADR/0019-security.md: a view of one's own arranges what the page gives (own-view.feature).
    Given I open the "settings" page
    When I open the page's structure with Customize
    And I make the cell "echo-demo" a "antd-input" in the structure
    Then the structure's problem says "The page does not have the cell “echo-demo” here for you"
    And the page cannot be saved

  Scenario: What I typed in a widget's settings is still there after the structure was shown, whatever I changed in it
    Given I open the "settings" page
    When I edit the page
    And I edit the cell "label-main"
    And I set the setting "text" to "Half typed"
    And I show the page's structure again
    And I take the cell "echo-counter" out of the structure
    And I go back from the structure to the page
    Then the page has 11 cells
    And the setting "text" holds "Half typed"
    # Taken into the edit, it is no part of the layout: the text is the saved one, and the banner says what is unsaved.
    When I save the widget
    And I show the page's structure again
    And I undo what was removed in the structure
    Then the structure marks no change
    And the edit banner reads "Settings of a widget, not saved yet."

  Scenario: A text that takes away a widget whose settings are not finished asks before they close
    Given I open the "settings" page
    When I edit the page
    And I edit the cell "label-main"
    And I set the setting "text" to ""
    And I show the page's structure again
    And I take the cell "label-main" out of the structure
    And I go back from the structure to the page
    Then I am asked to close the settings of "WIREWORK PLAYGROUND!!!"
    When I keep the settings
    Then the page's structure is shown in the page's place
    When I go back from the structure to the page
    And I close the settings
    Then the page has 11 cells
    And the widget editor is closed

  Scenario: A widget being set up is still there after the structure was shown
    Given I open the "builder" page
    When I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I open the page's structure with Customize
    And I go back from the structure to the page
    And I cancel the page edit
    Then the add widget button is enabled
    When I add the widget
    Then the page has 1 cells
