Feature: The whole page as text — each widget with what it reads, what it does and how it is set up
  In an edit for everyone or for a role an administrator can choose "Whole
  page" above the text: not only the layout, but every widget complete, in
  its place, also inside a card. Each widget's name stands at its place, and
  Find knows it. It is the same edit: Undo, the marks, Save and Discard are
  one for both texts. What the page cannot take is said under the line it
  stands in. Save names every role whose part of the page was changed too.
  (doc/ADR/0033-page-structure-as-text.md)

  Scenario: What a widget says and does is changed where the widget stands, and found by the name it has on the page
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "admin"
    And I edit for everyone
    And I open the whole page as text with Customize
    Then the text names the widget "Wirework playground"
    When I look for "Administrator" in the text
    Then the line above the text says "Tag"
    When I look for "Reset counter" in the text
    Then the line above the text says "When clicked: runs reset-counter."
    When I put '"label": "Start again"' in the place of '"label": "Reset counter"' in the text
    Then the text names the widget "Start again"
    And the whole page marks 1 difference from the saved one
    When I choose "settings/reset-all" from what can stand in the place of '"call": "reset-counter"'
    Then the line above the text says "When clicked: runs settings/reset-all."
    When I save the page
    Then a toast says "Saved. This is now everyone's page."
    And the cell "button-reset" reads "Start again"
    When I type "Sergey" into the input
    And I click the button "Start again"
    Then the state JSON does not contain '"displayName"'

  Scenario: What the page cannot take is said under its line, and asked about before the text is left
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And I open the whole page as text with Customize
    And I put '"call": "reset-countr"' in the place of '"call": "reset-counter"' in the text
    Then under its line the text says "There is no action “reset-countr”. Did you mean “reset-counter”?"
    And the page cannot be saved
    When I show the layout as text
    Then I am asked to discard what I changed in the text
    When I discard the text
    Then the structure marks no change

  Scenario: What is typed sign by sign is a text with mistakes on its way, and the lines around it stay as they are
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And I open the whole page as text with Customize
    And I type '"value": "demo.other"' over '"value": "demo.counter"' in the text
    Then the line above the text says "At demo.other there is now nothing."
    When I type '"confirm": "Sure",' on a new line under '"variant": "danger",' in the text
    Then the text has '"confirm": "Sure",' on a line between '"variant": "danger",' and '"on": {'
    When I type '"label": "Start again",' over '"label": "Reset counter",' in the text
    And I save the page
    Then a toast says "Saved. This is now everyone's page."
    And the cell "button-reset" reads "Start again"

  Scenario: In a window as narrow as a phone what the text is, is said once, and what replaces waits for its button
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And I open the whole page as text with Customize
    Then 3 sentences say what the whole page's text is
    When the browser window is 575 pixels wide
    Then 1 sentence says what the whole page's text is
    When I look for "Reset counter" in the text and leave Find open
    Then Find has room for the text, and what replaces is there with a press

  Scenario: On a phone the text is in view when the whole page is chosen, and stays where it is while one types
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And the page has a phone's window to itself
    And I open the whole page as text with Customize
    Then at least 5 lines of the text are in view with nothing scrolled
    When I look for '"Reset counter"' in the text and leave Find open
    Then the text stays where it is while I write " again" after what was found, on a phone 390 or 430 pixels wide
    And the text moves no more than a line when I write '"' there, for "A mistake in line"

  Scenario: The layout and the whole page are two texts of one edit
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And I open the page's structure with Customize
    And I take the cell "echo-demo" out of the structure
    And I show the whole page as text
    And I put '"label": "Start again"' in the place of '"label": "Reset counter"' in the text
    And I press Undo
    Then the text names the widget "Reset counter"
    When I press Redo
    And I show the layout as text
    Then the structure does not hold the cell "echo-demo"
    When I save the page
    Then the cell "button-reset" reads "Start again"
    When I sign in as "qa"
    Then the page has 11 cells
    And the cell "button-reset" reads "Start again"

  Scenario: An edit for everyone may change what a role sees, and Save says for whom
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And I open the whole page as text with Customize
    And I put '"id": "echo-state"' in the place of '"id": "echo-demo"' in the text, where it stands the 2nd time
    Then the edit banner says "You also changed what these roles see: admin."
    And the save button reads "Save for everyone and the admin role"
    When I save the page
    Then a toast says "Saved. This is now everyone's page. What these roles see is changed too: admin."
    And the cell "echo-demo" shows its widget
    When I sign in as "admin"
    Then the cell "echo-state" shows its widget

  Scenario: An edit for a role changes no other role's part
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for the role "admin"
    And I open the whole page as text with Customize
    And I put '"id": "echo-state"' in the place of '"id": "echo-demo"' in the text, where it stands the 2nd time
    Then under its line the text says "People with the wirework-admin role see this. To change it, save or discard first, then choose “Customize for the wirework-admin role”."
    And the page cannot be saved

  Scenario: What is inside a card is every version's, and stands in the card's place
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And I open the whole page as text with Customize
    And I put '"id": "select-rows"' in the place of '"id": "select-page-size"' in the text
    Then the edit banner says "What you changed inside a card changes in every version."
    And "Save as a new version…" behind the arrow beside Save is locked: "You changed what is inside a card. That is the same in every version for everyone. Use Save."
    When I save the page
    Then the cell "select-rows" shows its widget

  Scenario: The whole page is an administrator's, and not to be changed for oneself
    Given I open the "settings" page
    And the server has had time to answer
    When I open the page's structure with Customize
    Then there is one text to choose
    When I cancel the page edit
    And I sign in as "wirework-admin"
    And I enable the user overlay
    And I open the page's structure with Customize
    Then the whole page cannot be chosen: "The whole page cannot be changed for yourself: what a widget reads and does is the same for everybody. Customize for everyone or for a role to change it."

  Scenario: When its code does not arrive the switch says so, and a press asks for it again
    Given I open the "settings" page
    And the server has had time to answer
    When I sign in as "wirework-admin"
    And I edit for everyone
    And the code of the whole page's text does not arrive the first time
    And I open the page's structure with Customize
    Then the switch says "The whole page could not be loaded."
    When I load the whole page's text again
    And I show the whole page as text
    Then the text names the widget "Wirework playground"
