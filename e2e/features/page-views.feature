Feature: Page views
  A page has VIEWS: the team's shared layouts (its "default", which is said
  as "Original page", and any other the configuration ships) and the user's
  own. One list above the page offers them all, grouped by whose they are —
  "For everyone", "For a role", "Only yours" —; choosing one is a personal
  preference and needs no permission. The view's actions are in one menu in
  the same bar: Save as copies the shown view under a new name — the user's
  own while they see their page, a shared one while they see everyone's (how
  an administrator ships alternatives); Rename and Delete work on the
  audience's own only; Share gives the view as a file a colleague imports
  under Import. Creating, renaming, deleting and importing a view change a
  page, so they wait for the editing permission like Customize does.

  Scenario: The settings page offers the team's two views, both under "For everyone"
    Given I open the "settings" page
    Then the page uses the "default" view, which is "For everyone"
    And the view list offers "default" as "For everyone"
    And the view list offers "compact" as "For everyone"
    When I choose the view "compact"
    Then the page uses the "compact" view, which is "For everyone"
    And the page has 3 cells
    And the cell "echo-counter" is placed at x 6 y 1 w 6 h 2
    When I choose the view "default"
    Then the page has 12 cells

  Scenario: Saving my own view and switching between it and the team's
    Given I open the "settings" page
    When I choose the view "compact"
    And I save the view as "my-compact"
    Then the view panel is closed
    And the page uses the "my-compact" view, which is "Only yours"
    And the view list offers "my-compact" as "Only yours"
    And the page has 3 cells
    When I edit the page
    And I remove the cell "echo-counter"
    And I save the page
    Then the page uses the "my-compact" view, which is "Only yours"
    And the page has 2 cells
    When I choose the view "compact"
    Then the page has 3 cells
    When I choose the view "my-compact"
    Then the page has 2 cells
    When I switch to the "pagination" page
    And I switch to the "settings" page
    Then the page uses the "my-compact" view, which is "Only yours"
    And the page has 2 cells

  Scenario: Editing a prebuilt view while "my-own" exists makes a numbered copy
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I save the page
    Then the page uses the "my-own" view, which is "Only yours"
    When I choose the view "default"
    And I edit the page
    And I remove the cell "echo-demo"
    And I save the page
    Then the page uses the "my-own-2" view, which is "Only yours"
    And the view list offers "my-own" as "Only yours"
    And the view list offers "my-own-2" as "Only yours"

  Scenario: Renaming and deleting my own view
    Given I open the "settings" page
    When I save the view as "temporary"
    Then the page uses the "temporary" view, which is "Only yours"
    When I rename the view to "kept"
    Then the page uses the "kept" view, which is "Only yours"
    And the view list offers "kept" as "Only yours"
    And the view list does not offer "temporary"
    When I delete the view
    Then the page uses the "default" view, which is "For everyone"
    And the view list does not offer "kept"

  Scenario: A name a view already has is refused, with the reason
    Given I open the "settings" page
    When I save the view as "compact"
    Then the view panel says 'There is already a version named "compact"'
    When I save the view as "v1.0"
    Then the view panel says "cannot contain a dot"
    # What an edit nobody named is kept under: "Back to the original" takes it away, so nobody's own name may be it.
    When I save the view as "my-own"
    Then the view panel says "The page uses the name “my-own” itself. Give it another name"
    # What the bar says for it: "Showing Original page" is the original page and no other.
    When I save the view as "Original page"
    Then the view panel says "The page uses the name “Original page” itself. Give it another name"

  Scenario: Sharing a view as JSON
    Given I open the "settings" page
    When I choose the view "compact"
    And I share the view
    Then the shared view JSON contains '"kind": "wirework-page-view"'
    And the shared view JSON contains '"page": "settings"'
    And the shared view JSON contains '"name": "compact"'
    And the shared view JSON contains '"engine": "react-grid-layout"'

  Scenario: Importing a shared view makes it one of mine
    Given I open the "settings" page
    When I import the view:
      """
      {
        "kind": "wirework-page-view",
        "version": 1,
        "page": "settings",
        "name": "pasted",
        "template": {
          "engine": "react-grid-layout",
          "cells": [
            { "id": "label-main", "widget": "antd-label", "model": "widgets.settings.banner", "template": "default", "x": 0, "y": 0, "w": 12, "h": 1 }
          ]
        }
      }
      """
    Then the view panel is closed
    And the page uses the "pasted" view, which is "Only yours"
    And the page has 1 cell
    And the label reads "WIREWORK PLAYGROUND!!!"

  Scenario: regression: "My version", shared, is imported as it is: nobody has to give it a name first
    Given I open the "settings" page
    When I edit the page
    And I remove the cell "echo-demo"
    And I save the page
    And I share the view
    And I keep the shared view
    # A fresh opening of the page is a colleague's browser.
    And I open the "settings" page
    Then the page has 12 cells
    When I import the kept view
    Then the view panel is closed
    And the page uses the "my-own" view, which is "Only yours"
    And the page has 11 cells
    # One of theirs is never put in its place.
    When I import the kept view
    Then the view panel is closed
    And the page uses the "my-own-2" view, which is "Only yours"
    And the view list offers "my-own" as "Only yours"

  Scenario: An import is refused when the text is not a view, is for another page, or takes a name in use
    Given I open the "settings" page
    When I import the view:
      """
      { "hello": "world" }
      """
    Then the view panel says "This is not a version of a Wirework page"
    When I import the view:
      """
      { "kind": "wirework-page-view", "version": 1, "page": "pagination", "name": "x", "template": { "engine": "react-grid-layout", "cells": [] } }
      """
    Then the view panel says 'This version is for the page "pagination"'
    When I import the view as "default":
      """
      { "kind": "wirework-page-view", "version": 1, "page": "settings", "name": "x", "template": { "engine": "react-grid-layout", "cells": [] } }
      """
    Then the view panel says 'There is already a version named "default"'

  Scenario: With the overlay off a saved view is prebuilt — how an administrator ships one
    Given I open the "builder" page
    Then no view can be chosen
    When I choose the "antd-label" widget
    And I set the setting "text" to "Shared text"
    And I add the widget
    And I save the view as "team-wide"
    Then the view panel is closed
    And the page uses the "default" view, which is "For everyone"
    And no view can be chosen
    When I enable the user overlay
    Then the view list offers "team-wide" as "For everyone"
    When I choose the view "team-wide"
    Then the page uses the "team-wide" view, which is "For everyone"
    And the page has 1 cell

  Scenario: Without the editing permission a view can be chosen but not saved
    Given I open the "settings" page
    When the server has had time to answer
    And the store holds at "app.permissions":
      """
      { "editPages": false }
      """
    Then views cannot be saved
    When I choose the view "compact"
    Then the page uses the "compact" view, which is "For everyone"
