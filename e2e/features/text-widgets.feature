Feature: The text editor and the text comparison
  Two widgets for a text in the page's data. The TEXT EDITOR is for writing:
  what is typed is in the data at once; given a second text, it marks what
  differs from it, puts one change back alone, and shows the two side by
  side. The TEXT COMPARISON is for reading: two texts beside each other on
  the page. The Editor page shows both for one plan: the draft, compared with
  what is published. (doc/ADR/0034-text-editor-widgets.md)

  Scenario: What I write is in the page's data at once, and every widget that shows the text shows it
    Given I open the "editor" page
    When I write "[1, 2]" in the text of the cell "editor-main"
    Then the state JSON contains '"draft": "[1, 2]"'
    And the comparison in the cell "comparison-main" shows "[1, 2]" beside '"name": "nightly",'

  Scenario: What differs is marked, and one change is put back without the others
    Given I open the "editor" page
    Then the cell "editor-main" says "Difference 1 of 4"
    And the text in the cell "editor-main" marks '"retries": 3,' as changed
    And the text in the cell "editor-main" marks '"stopOnFirstFailure": false,' as removed
    When I put back what was removed in the text of the cell "editor-main"
    Then the cell "editor-main" says "3 differences"
    And the comparison in the cell "comparison-main" says "Difference 1 of 3"
    When I take my last step in the text of the cell "editor-main" back
    Then the cell "editor-main" says "Difference 3 of 4"
    And the comparison in the cell "comparison-main" says "Difference 1 of 4"

  Scenario: The two texts stand side by side in a dialog, and I write there as well
    Given I open the "editor" page
    When I press the button "Compare side by side" in the cell "editor-main"
    Then the dialog "Compare side by side" shows '"retries": 1,' in "Published — read only"
    And the dialog "Compare side by side" shows '"retries": 3,' in "Draft"
    When I write "[]" in "Draft" of the dialog "Compare side by side"
    And I close the dialog with Escape
    Then the button "Compare side by side" in the cell "editor-main" holds the keyboard's focus
    And the state JSON contains '"draft": "[]"'

  Scenario: A text that is not valid JSON says why, and is in the data all the same
    Given I open the "editor" page
    When I write "[1, 2" in the text of the cell "editor-main"
    Then the cell "editor-main" says "The text is not valid JSON"
    And the state JSON contains '"draft": "[1, 2"'
    When I write "{}" in the text of the cell "editor-main"
    Then the cell "editor-main" says nothing is wrong with its text

  Scenario: The second text changes in the data, and both widgets show what differs from it now
    Given I open the "editor" page
    When I write "[1]" in the text of the cell "editor-main"
    And the store holds at "editor.published":
      """
      "[1]"
      """
    Then the cell "editor-main" says "No differences"
    And the comparison in the cell "comparison-main" says "No differences"

  Scenario: The comparison leads from one difference to the next, and nothing in it writes
    Given I open the "editor" page
    Then the comparison in the cell "comparison-main" says "Difference 1 of 4"
    When I press the button "Next difference" in the cell "comparison-main"
    Then the comparison in the cell "comparison-main" says "Difference 2 of 4"
    When I press keys in the texts of the cell "comparison-main"
    Then the comparison in the cell "comparison-main" shows '"retries": 3,' beside '"retries": 1,'
    And the cell "comparison-main" has no button to put something back
    And the cell "editor-main" says "Difference 1 of 4"

  Scenario: Texts that come back to the comparison move nobody to it
    Given I open the "editor" page
    When I press the button "Next difference" in the cell "comparison-main"
    And the store holds at "editor.published":
      """
      null
      """
    Then the cell "comparison-main" says "Nothing to compare yet"
    And the page stays where it is when the store holds at "editor.published":
      """
      "[1]"
      """
    And the comparison in the cell "comparison-main" says "Difference 1 of 1"

  Scenario: A text editor put on a page by its author works on the paths the builder suggests
    Given I open the "builder" page
    When I choose the "antd-text-editor" widget
    And I add the widget
    And I write "a note" in the text of the cell "custom-1"
    Then the state JSON contains '"value": "a note"'
    # The suggested second text is not there yet.
    And the cell "custom-1" says "Nothing to compare yet"

  Scenario: A new text editor has lines of its text in sight, before there is a second text and after
    Given I open the "builder" page
    When I choose the "antd-text-editor" widget
    And I add the widget
    And the store holds at "builder.textEditor.value":
      """
      "one\ntwo\nthree\nfour\nfive\nsix\nseven"
      """
    Then the cell "custom-1" shows at least 4 lines of its text
    When the store holds at "builder.textEditor.compareWith":
      """
      "one\n2\nthree\nfour\nfive\nsix\nseven"
      """
    Then the cell "custom-1" says "Difference 1 of 1"
    And the cell "custom-1" shows at least 3 lines of its text

  Scenario: A new text editor that compares with nothing is an editor and no more
    Given I open the "builder" page
    When I choose the "antd-text-editor" widget
    And I clear the "input" port "compareWith"
    And I add the widget
    And the store holds at "builder.textEditor.value":
      """
      "one\ntwo\nthree\nfour\nfive\nsix\nseven"
      """
    Then the cell "custom-1" shows at least 5 lines of its text
    And the text of the cell "custom-1" is not compared with anything

  Scenario: A new text comparison says that its texts are not there yet, and has lines in sight when they are
    Given I open the "builder" page
    When I choose the "antd-text-comparison" widget
    And I add the widget
    Then the cell "custom-1" says "Nothing to compare yet"
    When the store holds at "builder.textComparison":
      """
      { "value": "one\ntwo\nthree\nfour\nfive\nsix", "compareWith": "one\n2\nthree\nfour\nfive\nsix" }
      """
    Then the comparison in the cell "custom-1" shows "two" beside "2"
    And the cell "custom-1" shows at least 5 lines of its text

  Scenario: What is no text in the page's data is not written over
    Given I open the "editor" page
    When the store holds at "editor.draft":
      """
      { "retries": 1 }
      """
    Then the cell "editor-main" says "“Draft” is not a text in the page's data"
    And the cell "editor-main" has no text to write in
    And the cell "comparison-main" says "“Draft” is not a text in the page's data"
    When the store holds at "editor.draft":
      """
      "[1]"
      """
    And I write "[2]" in the text of the cell "editor-main"
    Then the state JSON contains '"draft": "[2]"'
