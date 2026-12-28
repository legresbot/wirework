Feature: A heavy widget's code is loaded only by the pages that show it
  The Editor page shows a text editor and a text comparison, which bring a
  heavy library with them (CodeMirror). Their code is not part of what every
  page downloads: a page asks for it when it shows them, a cell shows a
  placeholder until the code arrives, and code that does not arrive is that
  one cell's problem, which can be asked for again.

  Scenario: A page that does not show the editor never loads its code
    Given I open the "settings" page
    When the server has had time to answer
    Then the code of the widget "antd-text-editor" was not loaded
    When I switch to the "pagination" page
    And the server has had time to answer
    Then the code of the widget "antd-text-editor" was not loaded

  Scenario: The editor's page shows a placeholder until its code arrives
    Given the server is slow to answer
    And I open the "editor" page
    Then the cell "editor-main" is loading
    # The widgets beside it do not wait for it.
    And the cell "label-editor-title" reads "Editor — the plan of the nightly runs: what is published, and the draft somebody works on"
    When the server has had time to answer
    Then the cell "editor-main" shows its widget
    And the text in the cell "editor-main" shows the line '"name": "nightly",'
    And the code of the widget "antd-text-editor" was loaded once
    And no widget has crashed

  Scenario: Code that fails to load is one cell's problem, and can be asked for again
    Given the code of the widgets cannot be fetched
    And I open the "editor" page
    Then the cell "editor-main" says its widget could not be loaded
    And the cell "label-editor-title" reads "Editor — the plan of the nightly runs: what is published, and the draft somebody works on"
    And the code of the widget "antd-text-editor" was not loaded
    When the code of the widgets can be fetched again
    And I load the widget of the cell "editor-main" again
    Then the cell "editor-main" shows its widget
    And the code of the widget "antd-text-editor" was loaded once
    # Each cell asks for its own.
    And the cell "comparison-main" says its widget could not be loaded

  Scenario: Coming back to the editor's page does not load its code a second time
    Given I open the "editor" page
    Then the cell "editor-main" shows its widget
    When I switch to the "settings" page
    And I switch to the "editor" page
    Then the cell "editor-main" shows its widget
    And the code of the widget "antd-text-editor" was loaded once
