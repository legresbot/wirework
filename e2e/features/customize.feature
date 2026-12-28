Feature: Customizing a page — one bar, plain words, nothing lost without asking
  Above a page is one line. At its left it says what the page is shown as —
  the original page, or my version of it, with the way back —, at its right
  is ONE button that says whose page it changes: "Customize for me". The
  same for somebody else is behind its arrow, and what a person seldom needs
  behind three dots: what is done with a view, the page as somebody else
  sees it, the page as a file under "Admin". While a page is changed, a strip
  takes the line's place: whose page it is and who will see it, how many
  changes wait, Undo and Redo, Save and Discard. Nothing is kept until Save;
  what succeeded is confirmed in a toast; nothing is thrown away without
  asking; an action that cannot be used says why.

  Scenario: The bar says what the page is shown as, and whose page a change would be
    Given I open the "infinite-list" page
    Then the page uses the "default" view, which is "For everyone"
    And the edit target is "Only me"
    And the page can be edited
    And the way back to the original is not offered
    And customizing for "Everyone" is explained as "The shared page everybody starts from"
    And customizing for "Role: admin" is explained as "Everybody who has the role admin"

  Scenario: What a person set in the page's widgets is theirs too — the bar says so, and offers the way back
    # The demo's person gave the label words of their own long ago, and never moved a widget.
    Given I open the "settings" page
    Then the page uses the "default" view, which is "For everyone"
    And the label reads "WIREWORK PLAYGROUND!!!"
    And the bar says "with your changes to its widgets"
    When I press "Back to the original" in the bar
    Then I am asked whether to go back to the original, and told "What you set in its widgets is taken away."
    When I go back to the original
    Then the label reads "Wirework playground"
    And the way back to the original is not offered

  Scenario: One menu behind three dots holds the view's actions — and, for an administrator, the page's file under "Admin"
    Given I open the "settings" page
    Then the actions of the view are behind three dots, named "More actions"
    # The demo's person is a QA: no "Admin" for them.
    And the actions of the view have no "Admin" submenu
    When I sign in as "admin"
    Then the actions of the view are behind three dots, named "More actions"
    And the "Admin" submenu of the actions offers "Export full page…, Import full page…, Export AI instructions…"

  Scenario: The edit banner says whose page is changed and who will see it, and counts the unsaved changes
    Given I open the "settings" page
    When I edit the page
    Then the edit banner says "You are changing this page for yourself. Nobody else will see it."
    # The view is the team's: a widget moved or taken off makes a version of the person's own — the banner says so first.
    And the edit banner says of the version "Starting from “Original page”. A changed layout becomes a new version."
    And the edit banner says "Nothing is kept until you save."
    And the edit banner is blue
    And the edit banner holds the keyboard's focus
    And the edit banner counts no changes
    And the save button reads "Done"
    When I remove the cell "echo-demo"
    Then the edit banner counts 1 change
    And the save button reads "Save for me"
    When I save the page
    Then there is no edit banner
    And a toast says "Saved. Only you see the page like this."
    And the button to customize holds the keyboard's focus
    And the page uses the "my-own" view, which is "Only yours"

  Scenario: Editing a view of my own names it and says nothing of a new one — saving changes it in place
    Given I open the "settings" page
    When I save the view as "mine-to-change"
    And I edit the page
    Then the edit banner says of the version "Version: mine-to-change"
    When I remove the cell "echo-demo"
    And I save the page
    Then the page uses the "mine-to-change" view, which is "Only yours"

  Scenario: A change for somebody else begins at once, in another colour, and says who will see it
    Given I open the "settings" page
    When I customize for "Role: admin"
    Then the edit banner says "You are changing this page for everybody with the admin role. They see it once you save. Other versions, such as people's own, keep their layout, but get new words and settings of widgets they have not set up themselves."
    And the edit banner is yellow
    When I cancel the page edit
    Then the edit target is "Role: admin"
    And the bar says "The admin role sees"
    When I customize for "Everyone"
    Then the edit banner says "You are changing this page for everyone. They see it once you save. Other versions, such as people's own, keep their layout, but get new words and settings of widgets they have not set up themselves. Roles with a version of their own: admin, wirework-admin."
    And the edit banner is yellow
    When I cancel the page edit
    Then the bar says "Showing everyone's page"
    When I press "Show my page" in the bar
    Then the edit target is "Only me"
    And the button to customize holds the keyboard's focus
    And the page uses the "default" view, which is "For everyone"

  # The owner's decision: "Nobody else will see it" is true without exceptions, also of an administrator's edit.
  Scenario: For myself I change what a widget says, never what it reads or does — that is everybody's, and changed for everyone
    Given I open the "settings" page
    And I sign in as "admin"
    When I enable the user overlay
    And I edit the page
    And I edit the cell "counter-main"
    Then the widget editor keeps inputs and reactions read-only
    And the widget editor says "belong to the page everyone has — customize it for everyone to change them"
    When I set the setting "label" to "Mine alone"
    And I save the widget
    And I save the page
    Then a toast says "Saved. Only you see the page like this."
    # The place the reason names is the one where it can be changed.
    When I customize for "Everyone"
    And I go back from the structure to the page
    And I edit the cell "counter-main"
    And I set the "input" port "value" to "demo.elsewhere"
    And I save the widget
    And I save the page
    Then the state editor "views" contains '"value": "demo.elsewhere"'

  Scenario: Leaving the page by the menu with unsaved changes asks first, and staying keeps them
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I press "pagination" in the menu
    Then I am asked to discard the unsaved changes
    When I keep editing
    Then the "settings" page is shown
    And the edit banner counts unsaved changes
    When I press "pagination" in the menu
    And I discard the changes
    Then the "pagination" page is shown

  # Every step in the menu starts a page over, also the one that is shown: inside a card its entry looks like a way back.
  Scenario: The menu's entry for the page one is on asks before it starts the page over
    Given I open the "settings" page
    When I edit the page
    And I edit the content of the cell "card-preferences"
    And I remove the cell "date-report-day"
    And I press "settings" in the menu
    Then I am asked to discard the unsaved changes
    When I keep editing
    Then the breadcrumb reads "Settings › Preferences"
    And the edit banner counts 1 change
    When I press "settings" in the menu
    And I discard the changes
    Then there is no breadcrumb
    And there is no edit banner
    And the "settings" page is shown

  Scenario: Signing in as somebody else with unsaved changes asks first
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I try to sign in as "admin"
    Then I am asked to discard the unsaved changes
    When I keep editing
    Then the edit banner counts unsaved changes
    And the page has 11 cells

  Scenario: Importing a view or deleting one while changes are unsaved says so before anything is lost
    Given I open the "settings" page
    When I save the view as "doomed"
    And I edit the page
    And I remove the cell "echo-demo"
    And I start importing a view
    Then I am asked to discard the unsaved changes
    When I keep editing
    And I start deleting the view
    Then the delete dialog says the unsaved changes are discarded too
    When I keep the view
    Then the edit banner counts unsaved changes

  Scenario: "Discard changes" before importing a view means it — the edit ends at once, whatever the dialog does next
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I start importing a view
    And I discard the changes
    Then there is no edit banner
    And the page has 12 cells
    When I press Escape in the import dialog
    Then the view panel is closed
    And there is no edit banner

  Scenario: In a dialog Enter saves and Escape cancels
    Given I open the "settings" page
    When I start saving the view as a new one
    And I type the name "by-keyboard" and press Enter
    Then a toast confirms "Saved the version “by-keyboard”"
    And the page uses the "by-keyboard" view, which is "Only yours"
    When I start saving the view as a new one
    And I press Escape in the dialog
    Then the view panel is closed
    And the page uses the "by-keyboard" view, which is "Only yours"

  Scenario: Somebody who may not edit is told why, and can still see the page as somebody else has it
    Given I open the "settings" page
    When the server has had time to answer
    And the store holds at "app.permissions":
      """
      { "editPages": false }
      """
    Then the page cannot be edited because "Your permissions do not include editing pages"
    And nobody else can be customized for
    When I disable the user overlay
    Then the bar says "Showing everyone's page"
    And the page cannot be edited because "Your permissions do not include editing pages"

  Scenario: Discarding unsaved changes asks first, and "Keep editing" keeps them
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I press Discard in the edit banner
    Then I am asked to discard the unsaved changes
    When I keep editing
    Then the edit banner counts unsaved changes
    And the page has 11 cells
    When I press Discard in the edit banner
    And I discard the changes
    Then there is no edit banner
    And the page has 12 cells

  Scenario: While a page is changed nothing leads to another view or another audience's page — the way there is Discard, which asks
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    Then the page cannot be switched to another view or audience
    When I press Discard in the edit banner
    Then I am asked to discard the unsaved changes
    When I discard the changes
    And I choose the view "compact"
    Then the page uses the "compact" view, which is "For everyone"
    When I disable the user overlay
    Then the edit target is "Everyone"

  Scenario Outline: One press is one change and Undo takes back exactly that — on "<engine>"
    Given I open the "builder" page
    When I select the "<engine>" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "Team news"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "Birthdays"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "Lunch"
    And I add the widget
    And I enable the user overlay
    And I edit the page
    # Every widget goes by its own words, never by an id.
    Then the tools of the cell "custom-2" name it "Birthdays"
    When I remove the cell "custom-2"
    Then the edit banner counts 1 change
    And the widgets on the page are "Team news, Lunch"
    When I press Undo
    Then the edit banner counts no changes
    And there is nothing to undo
    And the widgets on the page are "Team news, Birthdays, Lunch"
    When I press Redo
    Then the edit banner counts 1 change
    And the widgets on the page are "Team news, Lunch"
    # Shown again it is found at once, wherever its engine puts it.
    When I show the hidden widget "custom-2" again
    Then the widgets on the page are "Team news, Birthdays, Lunch"
    And the cell "custom-2" is marked as the one that came
    # In its old place: the page is the saved one again.
    And the edit banner counts no changes
    And no widget is hidden

    Examples:
      | engine            |
      | react-grid-layout |
      | gridstack         |
      | flexlayout        |
      | flex-rows         |
      | css-grid          |

  Scenario: Undo takes back only the last of several changes, whatever it was
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I edit the cell "label-main"
    And I set the setting "text" to "My words"
    And I save the widget
    And I drag the cell "counter-main" onto the cell "label-main"
    Then the edit banner counts 3 changes
    When I press Undo
    Then the edit banner counts 2 changes
    And the cell "counter-main" is placed at x 0 y 1 w 6 h 2
    And the label reads "My words"
    And the page has 11 cells
    When I press Redo
    Then the cell "counter-main" is placed at x 0 y 0 w 6 h 2
    And the edit banner counts 3 changes

  # The strip's button is above the form and in sight; the form's own is often under the screen's edge.
  Scenario: Words typed in a widget's form are a change already, and the strip's button saves them with the page
    Given I open the "settings" page
    When I edit the page
    And I edit the cell "label-main"
    And I set the setting "text" to "My words"
    Then the edit banner counts 1 change
    When I save the page
    Then a toast says "Saved. Only you see the page like this."
    And the label reads "My words"

  Scenario: Taking widgets off with the keyboard goes on from one to the next, and never loses its place
    Given I open the "settings" page
    When I edit the page
    And I hide the cell "echo-demo" with the keyboard
    Then the page has 11 cells
    And the button that hides another widget holds the keyboard's focus

  Scenario: Back to the original gives the page back as everybody has it, and says first what goes
    Given I open the "settings" page
    When I edit the page
    And I edit the cell "label-main"
    And I set the setting "text" to "My words"
    And I save the widget
    And I remove the cell "echo-demo"
    And I save the page
    Then the page uses the "my-own" view, which is "Only yours"
    When I press "Back to the original" in the bar
    Then I am asked whether to go back to the original, and told "What you moved, resized or hid on this page is taken away."
    And I am asked whether to go back to the original, and told "What you set in its widgets is taken away."
    And I am asked whether to go back to the original, and told "Nobody else is affected."
    When I keep my version
    Then the label reads "My words"
    When I press "Back to the original" in the bar
    And I go back to the original
    Then a toast says "This is the original page again"
    # The link went with what it did, and the keyboard is on the button beside it.
    And the button to customize holds the keyboard's focus
    And the page uses the "default" view, which is "For everyone"
    And the page has 12 cells
    And the label reads "Wirework playground"
    And the way back to the original is not offered

  Scenario: Back to the original keeps what was saved under a name, and says that it loses the words set in its widgets
    Given I open the "settings" page
    When I edit the page
    And I edit the cell "label-main"
    And I set the setting "text" to "My words"
    And I save the widget
    And I remove the cell "echo-demo"
    And I save the view as "mine"
    Then there is no edit banner
    And the page uses the "mine" view, which is "Only yours"
    # What was set in a widget during the edit is in the copy too, not its layout alone.
    And the label reads "My words"
    When I press "Back to the original" in the bar
    Then I am asked whether to go back to the original, and told "What you saved under a name stays in the list and keeps its layout, but loses what you set in its widgets: mine."
    When I go back to the original
    Then the page uses the "default" view, which is "For everyone"
    And the label reads "Wirework playground"
    When I choose the view "mine"
    Then the page has 11 cells
    And the label reads "Wirework playground"

  Scenario: In a narrow window no button is cut off — in the bar, in the strip, on the widgets
    Given I open the "settings" page
    When the browser window is 700 pixels wide
    Then no button of the bar or the page is cut off
    When I open the page's structure with Customize
    Then no button of the bar or the page is cut off
    When I go back from the structure to the page
    Then every widget of the page has a button that hides it
    And every widget of the page shows the name it is dragged by
    And no button of the bar or the page is cut off

  # As wide as a phone leaves it, beside the playground's menu of 240 pixels: two of the page's columns are 60 pixels.
  Scenario: regression: In a window as narrow as a phone each widget has its buttons, its name for a finger, and its corner
    Given I open the "settings" page
    When the browser window is 575 pixels wide
    And I open the page's structure with Customize
    And I go back from the structure to the page
    Then every widget of the page has a button that hides it
    And no button of the bar or the page is cut off
    And every widget of the page shows the corner it is resized by, beside its buttons
    And the cell "label-welcome" is placed at x 3 y 3 w 6 h 1
    When I drag the widget "label-welcome" down by its name with a finger
    Then the cell "label-welcome" is placed at x 3 y 4 w 6 h 1
    And the edit banner counts 1 change

  # A widget has one button more there, "Wrap in a card": a sign where its words have no room.
  Scenario: regression: In an edit for everyone too each widget of a narrow window has its name and all its buttons
    Given I open the "settings" page
    When I sign in as "admin"
    And the browser window is 700 pixels wide
    And I edit for everyone
    And I edit the page
    Then every widget of the page shows the name it is dragged by
    And no button of the bar or the page is cut off
    When I wrap the cell "tag-role" in a card
    Then the edit banner counts 1 change

  # A row whose cells are as wide as their content, and a tab of FlexLayout, which cuts off what does not fit.
  Scenario Outline: regression: neither is a button of a widget in a <what>, in a narrow window
    Given I open the "<page>" page
    When the browser window is 700 pixels wide
    And I open the page's structure with Customize
    And I go back from the structure to the page
    Then 3 widgets of the page have a button that hides them
    And no button of the bar or the page is cut off

    Examples:
      | what     | page       |
      | flex row | roles      |
      | tab      | flexlayout |

  Scenario: Saving, renaming and deleting a view are each confirmed in a toast
    Given I open the "settings" page
    When I save the view as "tight"
    Then a toast confirms "Saved the version “tight”"
    And the page uses the "tight" view, which is "Only yours"
    When I rename the view to "snug"
    Then a toast confirms "Renamed the version to “snug”"
    When I delete the view
    Then a toast confirms "Deleted the version “snug”"
    And the page uses the "default" view, which is "For everyone"

  Scenario: Deleting a view asks first, naming it, and "Keep it" keeps it
    Given I open the "settings" page
    When I save the view as "precious"
    And I start deleting the view
    Then the delete dialog names "precious" and says it cannot be undone
    When I keep the view
    Then the page uses the "precious" view, which is "Only yours"

  Scenario: Save as says who the new view will be for
    Given I open the "settings" page
    When I start saving the view as a new one
    Then the dialog says the new view is saved for "Only me"
    And the name offered is "Original page copy"

  Scenario: Beside Save, what was changed is kept as a new version, and the one it was changed in keeps its layout
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I save the view as "first"
    And I edit the page
    Then there is no other way to save yet
    When I remove the cell "label-main"
    And I choose "Save as a new version…" behind the arrow beside Save
    Then the name offered is "first copy"
    When I press Escape in the dialog
    Then the arrow beside Save holds the keyboard's focus
    And the edit banner counts 1 change
    When I choose "Save as a new version…" behind the arrow beside Save
    And I type the name "second" and press Enter
    Then a toast confirms "Saved the version “second”"
    And the page uses the "second" view, which is "Only yours"
    And the page has 10 cells
    When I choose the view "first"
    Then the page has 11 cells

  Scenario: A shared view can be downloaded as a file named after the page and the view
    Given I open the "settings" page
    When I share the view
    And I download the shared view
    Then the downloaded view file is "settings.default.view.json" and holds the view "default"

  Scenario: An action that cannot be used says why, under its name in the menu
    Given I open the "settings" page
    # The shown view is the team's: a person customizing for themselves cannot rename or delete it.
    Then the view action "Rename" is locked: "Only versions made for this audience can be renamed or deleted"
    And the view action "Delete" is locked: "Only versions made for this audience can be renamed or deleted"

  Scenario: A view name refused is said under the field, and the dialog stays for another try
    Given I open the "settings" page
    When I save the view as "compact"
    Then the view panel says 'There is already a version named "compact"'
    And the view name field is marked invalid
    When I save the view as "compact-too"
    Then the view panel is closed
    And a toast confirms "Saved the version “compact-too”"

  Scenario: Importing a page file says what it holds before it replaces anything, and says plainly that it replaces the shared page
    Given I open the "settings" page
    And I sign in as "admin"
    When I export the page
    And I keep the exported page
    And I open the import dialog
    Then the import button reads "Replace the shared page"
    And the import button is not offered yet
    When I paste the kept page into the import dialog
    Then the import panel says the file holds "Versions: default, compact"
    And the import button is offered as a destructive action
