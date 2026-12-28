Feature: CSS grid — a page laid out by template areas, and laid out again on the page itself
  "css-grid" lays a page out as a CSS grid of SLOTS. Its picture is CSS's own
  grid-template-areas, one line per row, every token the id of a widget and
  "." an empty slot — a widget spanning several slots is one area. In edit
  mode the picture is DRAWN on the page: a widget dragged by its bar onto a
  slot, onto another widget to swap places with it, or onto the line between
  two rows for a row of its own; an edge pulled over the slots it takes — a
  neighbour left with no slot waits in a tray under the grid until it is
  dragged back; an area drawn over empty slots, which stays without a widget
  until one is put in. Nothing is refused, and what would happen is said
  before it does. Every row and column has a head: its number, whose menu has
  its size. A widget's corner sets both sizes in one, how wide its column is
  and how tall its row. The keyboard and a finger can do all of it. The
  demo's run page is such a skeleton. (doc/ADR/0013-css-grid.md)

  Scenario: The run page is a css-grid skeleton
    Given I open the address "/demo/runs/123459"
    Then the page layout uses the "css-grid" engine
    And the grid has 6 rows and 3 columns
    And the grid columns are sized "1fr 1fr 12rem"
    And the cell "label-run-name" fills the slots "1-1/1-1"
    And the cell "status-run" fills the slots "1-2/1-2"
    And the cell "button-back" fills the slots "1-3/1-3"
    And the cell "steps-run" fills the slots "2-1/2-3"
    And the cell "descriptions-run" fills the slots "3-1/3-2"
    And the cell "timeline-run" fills the slots "3-3/3-3"
    And the cell "result-run" fills the slots "4-1/4-2"
    And the cell "button-retry" fills the slots "4-3/4-3"
    And the cell "dialog-retry" fills the slots "5-1/5-3"
    And the cell "echo-route" fills the slots "6-1/6-3"
    And the cells "label-run-name, button-back" sit side by side
    And the cell "label-run-name" is wider than the cell "button-back"
    And the cell "label-run-name" reads "Nightly regression"
    # A hidden widget leaves its slot empty: the picture does not move.
    And the cell "result-run" is hidden
    And the cell "result-run" fills the slots "4-1/4-2"

  Scenario: The FlexLayout page holds a third card on a CSS grid below the two — four engines on one page
    Given I open the "flexlayout" page
    And the server has had time to answer
    Then the page layout uses the "flexlayout" engine
    And the page has 3 cells
    And the container "card-session" runs on the "css-grid" engine
    And the cell "card-session" sits below the cell "card-counter"
    And the cell "card-session" sits below the cell "card-profile"
    And the container "card-session" holds the cells "label-session-name, tag-session-title, echo-session-roles"
    # The signed-in person as a skeleton: the name over two columns, the title in the third, the roles across below.
    And the cell "label-session-name" fills the slots "1-1/1-2"
    And the cell "tag-session-title" fills the slots "1-3/1-3"
    And the cell "echo-session-roles" fills the slots "2-1/2-3"
    And the cells "label-session-name, tag-session-title" sit side by side
    And the cell "echo-session-roles" sits below the cell "label-session-name"
    And the cell "label-session-name" reads "Alex Tester"
    And the tag reads "QA engineer"
    When I sign in as "admin"
    Then the cell "label-session-name" reads "Sam Keeper"
    And the tag reads "Administrator"

  Scenario: Widgets added in the builder each take a row, and "+" gives the grid a column and a row
    Given I open the "builder" page
    When I select the "css-grid" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "second"
    And I add the widget
    Then the page layout uses the "css-grid" engine
    And the grid has 2 rows and 1 column
    And the cell "custom-1" fills the slots "1-1/1-1"
    And the cell "custom-2" fills the slots "2-1/2-1"
    And there are no layout tools
    When I edit the page
    And I add a column
    And I drag the cell "custom-2" to the slot row 1 column 2
    Then the grid has 2 rows and 2 columns
    And the cell "custom-2" fills the slots "1-2/1-2"
    And the cells "custom-1, custom-2" sit side by side
    And the row 2 is empty
    When I remove row 2
    Then the grid has 1 row and 2 columns
    When I add a row
    And I pull the bottom edge of the cell "custom-2" to the slot row 2 column 2
    Then the grid has 2 rows and 2 columns
    And the cell "custom-2" fills the slots "1-2/2-2"
    When I save the page
    Then the state JSON contains '"engine": "css-grid"'
    And the state JSON contains '"custom-1 custom-2"'
    And the state JSON contains '". custom-2"'

  Scenario: A drop onto another widget swaps the two places
    Given I open the "builder" page
    When I select the "css-grid" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "second"
    And I add the widget
    And I edit the page
    And I drop the cell "custom-2" onto the cell "custom-1"
    Then the cell "custom-2" fills the slots "1-1/1-1"
    And the cell "custom-1" fills the slots "2-1/2-1"
    And the cell "custom-1" sits below the cell "custom-2"
    And every widget of the grid has a slot
    # The same drop by the slot's place: nothing is refused, the two swap back.
    When I drag the cell "custom-2" to the slot row 2 column 1
    Then the cell "custom-1" fills the slots "1-1/1-1"
    And the cell "custom-2" fills the slots "2-1/2-1"

  Scenario: A widget widened over its neighbour takes its slots, and the neighbour waits off the grid until it is dragged back
    Given I open the "builder" page
    When I select the "css-grid" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "second"
    And I add the widget
    And I edit the page
    And I add a column
    And I add a column
    # One row of three: the first widget over two thirds, the second in the last third.
    And I pull the right edge of the cell "custom-1" to the slot row 1 column 2
    And I drag the cell "custom-2" to the slot row 1 column 3
    And I remove row 2
    Then the grid has 1 row and 3 columns
    And the cell "custom-1" fills the slots "1-1/1-2"
    And the cell "custom-2" fills the slots "1-3/1-3"
    # Pulled over the last third, the first takes it: the second has no slot left and says so until it is placed.
    When I pull the right edge of the cell "custom-1" to the slot row 1 column 3
    Then the cell "custom-1" fills the slots "1-1/1-3"
    And the cell "custom-2" waits off the grid
    And 1 widget waits off the grid
    And the page warns 'cell "custom-2" has no slot'
    # Dragged from the tray onto the line below the last row it has a row of its own, all of it.
    When I drag the cell "custom-2" to the line below row 1
    Then the grid has 2 rows and 3 columns
    And the cell "custom-2" fills the slots "2-1/2-3"
    And every widget of the grid has a slot
    And the page shows no warnings
    # An edge pulled back lets the slots go; a neighbour with a rectangle left only shrinks.
    When I pull the right edge of the cell "custom-1" to the slot row 1 column 2
    Then the cell "custom-1" fills the slots "1-1/1-2"
    When I pull the bottom edge of the cell "custom-1" to the slot row 2 column 1
    Then the cell "custom-1" fills the slots "1-1/2-2"
    And the cell "custom-2" fills the slots "2-3/2-3"
    # Off the grid by hand, and back onto a widget: it takes the place, the other one waits.
    When I drag the cell "custom-2" off the grid
    Then the cell "custom-2" waits off the grid
    When I drop the cell "custom-2" onto the cell "custom-1"
    Then the cell "custom-2" fills the slots "1-1/2-2"
    And the cell "custom-1" waits off the grid
    And 1 widget waits off the grid

  Scenario: A press on an empty slot asks what goes there, by name, and a row goes only when nobody is lost with it
    Given I open the "builder" page
    When I select the "css-grid" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "second"
    And I add the widget
    And I edit the page
    And I add a column
    Then the grid has 2 rows and 2 columns
    # By the words each widget shows, never by its id.
    When I press the slot row 1 column 2
    Then the list offers the widgets "first, second"
    When I choose "second" from the list
    Then the cell "custom-2" fills the slots "1-2/1-2"
    And the cells "custom-1, custom-2" sit side by side
    # A row whose only widgets have no other slot cannot go, and says whose they are; an empty one can.
    And the row 1 cannot be removed, for "first and second" is only there
    When I remove row 2
    Then the grid has 1 row and 2 columns

  Scenario: An area that is no rectangle is said in words, and one press puts it right
    Given I open the address "/demo/runs/123459"
    When the store holds at "viewModels.pages.run.default.areas":
      """
      [
        "label-run-name status-run button-back",
        "steps-run steps-run steps-run",
        "descriptions-run descriptions-run timeline-run",
        "result-run result-run button-retry",
        "dialog-retry dialog-retry dialog-retry",
        "echo-route echo-route .",
        "echo-route . ."
      ]
      """
    # An L: the browser would drop the whole picture.
    Then the page warns 'area "echo-route" is not a rectangle'
    When I edit the page
    Then the grid says "Route (from the URL) does not fill a rectangle"
    When I have the grid put it right with "Make it a rectangle"
    Then the page shows no warnings
    And the cell "echo-route" fills the slots "6-1/7-2"

  Scenario: A column and a row are sized in the menu of their number, and saved
    Given I open the "builder" page
    When I select the "css-grid" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "second"
    And I add the widget
    And I edit the page
    And I add a column
    And I drag the cell "custom-2" to the slot row 1 column 2
    Then the grid columns are sized "1fr 1fr"
    When I set column 2 to 12 "rem"
    Then the grid columns are sized "1fr 12rem"
    And the cell "custom-1" is wider than the cell "custom-2"
    When I set column 1 to 1 "fr"
    And I set column 2 to 2 "fr"
    Then the grid columns are sized "1fr 2fr"
    And the menu of column 2 says "2 of 3 parts: twice as wide as column 1"
    And the cell "custom-2" is wider than the cell "custom-1"
    When I set row 1 to at least 120 pixels
    Then the grid rows are sized "minmax(120px, auto) auto"
    When I save the page
    Then the state JSON contains '"2fr"'
    And the state JSON contains '"minmax(120px, auto)"'

  Scenario: A widget's corner sets its width and its height, relative and fixed, and the page keeps both
    Given I open the address "/demo/runs/123459"
    And the server has had time to answer
    When I edit the page
    # Two flexible columns share their width anew; a row as tall as its content gets a height it has at least.
    And I pull the corner of the cell "label-run-name" a third of its width to the right and 64 pixels down
    Then the grid columns are sized "2fr 1fr 12rem"
    And the grid rows are sized "minmax(120px, auto) auto auto auto auto auto"
    And the cell "label-run-name" fills the slots "1-1/1-1"
    # Both are one change.
    When I press Undo
    Then the grid columns are sized "1fr 1fr 12rem"
    And the grid rows are sized "auto auto auto auto auto auto"
    And there is nothing to undo
    When I press Redo
    # Fixed stays fixed, in its own unit: the column in rem, the row in pixels.
    And I set row 3 to 260 pixels
    And I pull the corner of the cell "descriptions-run" 40 pixels to the left and 40 pixels down
    Then the grid columns are sized "2fr 1fr 14.5rem"
    And the grid rows are sized "minmax(120px, auto) auto 304px auto auto auto"
    When I save the page
    # Left and come back to, the page is drawn from what was saved.
    And I switch to the "settings" page
    And I go back in the browser
    Then the page layout uses the "css-grid" engine
    And there are no layout tools
    And the grid columns are sized "2fr 1fr 14.5rem"
    And the grid rows are sized "minmax(120px, auto) auto 304px auto auto auto"
    And the cell "descriptions-run" fills the slots "3-1/3-2"

  Scenario: A card's content on css-grid is edited as the page, and the layout goes where the edit target says
    Given I open the "builder" page
    When I choose the "antd-card" widget
    And I set the setting "title" to "Skeleton"
    And I add the widget
    Then the breadcrumb reads "Builder › Skeleton"
    When I select the "css-grid" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "inside"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "beside"
    And I add the widget
    Then the page layout uses the "css-grid" engine
    And the grid has 2 rows and 1 column
    When I edit the page
    And I add a column
    And I drag the cell "custom-3" to the slot row 1 column 2
    Then the cells "custom-2, custom-3" sit side by side
    When I save the page
    And I follow the breadcrumb "Builder"
    Then the container "custom-1" runs on the "css-grid" engine
    And the container "custom-1" holds the cells "custom-2, custom-3"

  Scenario: Come back from the content of a card on a css-grid page, the keyboard is on the button that led in
    Given I open the "builder" page
    When I select the "css-grid" layout engine
    And I choose the "antd-card" widget
    And I set the setting "title" to "Skeleton"
    And I add the widget
    And I go back with the button "Back to Builder"
    And I edit the page
    And I choose "Edit content" from the box of the cell "custom-1"
    Then the breadcrumb reads "Builder › Skeleton"
    When I go back with the button "Back to Builder"
    Then the button that leads into the cell "custom-1" holds the keyboard's focus

  Scenario: An area is drawn over empty slots, stays without a widget when the page is saved, and is filled later
    Given I open the "builder" page
    When I select the "css-grid" layout engine
    And I choose the "antd-label" widget
    And I set the setting "text" to "first"
    And I add the widget
    And I choose the "antd-label" widget
    And I set the setting "text" to "second"
    And I add the widget
    And I edit the page
    And I add a column
    And I add a column
    And I draw an area from the slot row 1 column 2 to the slot row 2 column 3
    Then the empty area 1 fills the slots "1-2/2-3"
    # What it could hold is asked at once, and need not be answered.
    And the list offers the widgets "first, second"
    When I close the list with Escape
    And I save the page
    Then the state JSON contains '"custom-1 empty-1 empty-1"'
    And the state JSON contains '"emptyAreas"'
    # Whoever reads the page sees nothing of it.
    And there are no layout tools
    When I edit the page
    Then the empty area 1 fills the slots "1-2/2-3"
    When I ask what can go into the empty area 1
    And I choose "second" from the list
    Then the cell "custom-2" fills the slots "1-2/2-3"
    And there is no empty area
    When I save the page
    Then the state JSON contains '"custom-1 custom-2 custom-2"'
    And the state JSON does not contain '"emptyAreas"'

  Scenario: A page is imported with the areas it keeps free, and a file that calls one by another name is refused
    Given I open the address "/demo/runs/123459"
    And I sign in as "admin"
    And the server has had time to answer
    When I try to import the page:
      """
      { "kind": "wirework-page", "version": 1, "versions": { "app": 2 }, "page": "run", "widgets": {},
        "templates": { "default": {
          "engine": "css-grid", "areas": ["label-run-name later"], "emptyAreas": ["later"],
          "cells": [{ "id": "label-run-name", "widget": "antd-label", "model": "widgets.run.name", "template": "default" }]
        } } }
      """
    Then the import is refused: 'an empty area is called "empty-" and a number'
    When I try to import the page:
      """
      { "kind": "wirework-page", "version": 1, "versions": { "app": 2 }, "page": "run", "widgets": {},
        "templates": { "default": {
          "engine": "css-grid", "areas": ["label-run-name empty-1"], "emptyAreas": ["empty-1"],
          "cells": [{ "id": "label-run-name", "widget": "antd-label", "model": "widgets.run.name", "template": "default" }]
        } } }
      """
    And I import the page
    Then the grid has 1 row and 2 columns
    And the page shows no warnings
    When I edit the page
    Then the empty area 1 fills the slots "1-2/1-2"

  Scenario: A row between two others comes with "+", or with a widget dropped on the line between them
    Given I open the address "/demo/runs/123459"
    And the server has had time to answer
    When I edit the page
    And I add a row below row 1
    Then the grid has 7 rows and 3 columns
    And the row 2 is empty
    And the cell "steps-run" fills the slots "3-1/3-3"
    When I remove row 2
    Then the grid has 6 rows and 3 columns
    # A widget with a row of its own takes the row along: there are as many as before.
    When I drag the cell "steps-run" to the line below row 3
    Then the grid has 6 rows and 3 columns
    And the cell "descriptions-run" fills the slots "2-1/2-2"
    And the cell "steps-run" fills the slots "3-1/3-3"
    And the cell "result-run" fills the slots "4-1/4-2"

  Scenario: The numbers of the columns stay in sight while the page scrolls, below whatever else stays at the window's top
    Given I open the address "/demo/runs/123459"
    And the server has had time to answer
    When I edit the page
    And I scroll the page down 600 pixels
    Then the numbers of the columns are in sight
    # Inside a widget the line with the way back stays there, too, under the application's bar.
    When I open the "flexlayout" page
    And the server has had time to answer
    And I edit the page
    And I edit the content of the cell "card-session"
    And I scroll the page down 400 pixels
    Then the line of the way back stands right under the bar
    And the numbers of the columns are in sight

  Scenario: A drag goes where the pointer is, also after the wheel, and Escape gives it up
    Given I open the address "/demo/runs/123459"
    And the server has had time to answer
    When I edit the page
    And I hold the cell "label-run-name" over the cell "status-run"
    Then the pointer says "swaps places with Status run"
    When I press the keys "Escape"
    Then nothing is dragged any more
    When I let go of the mouse
    Then the cell "label-run-name" fills the slots "1-1/1-1"
    And the edit banner counts no changes
    # The page moves under a hand that rests: what it means is what lies under it now, a row further down.
    When I hold the cell "label-run-name" over the cell "status-run"
    And I turn the wheel by 60 pixels
    Then the pointer says "with Pipeline"
    When I let go of the mouse
    Then the cell "label-run-name" fills the slots "2-1/2-3"
    And the cell "steps-run" fills the slots "1-1/1-1"

  Scenario: The keyboard does the same: a widget is picked up, goes from place to place, and is put down
    Given I open the address "/demo/runs/123459"
    And the server has had time to answer
    When I edit the page
    And I pick up the cell "steps-run" with the keyboard
    And I press the keys "ArrowUp, ArrowUp"
    Then it is read out: "Pipeline swaps places and sizes with Nightly regression"
    When I press the keys "Escape"
    Then it is read out: "Cancelled. Nothing changed."
    And the edit banner counts no changes
    When I pick up the cell "steps-run" with the keyboard
    And I press the keys "ArrowUp, ArrowUp, ArrowUp"
    Then it is read out: "Pipeline gets a row of its own above row 1. Row 2 goes with it."
    When I press the keys "Enter"
    Then the cell "steps-run" fills the slots "1-1/1-3"
    And the cell "label-run-name" fills the slots "2-1/2-1"
    And it is read out: "Pipeline: row 1, columns 1 to 3. The row it left is gone."
    And the bar of the cell "steps-run" holds the keyboard's focus
    # Without a drag, and without knowing the keys.
    When I choose "Change size…" from the box of the cell "steps-run"
    And I press "Narrower" in the panel
    And I press "Keep this size" in the panel
    Then the cell "steps-run" fills the slots "1-1/1-2"

  Scenario: On a phone the page is its names, a tap picks a widget up, and a finger drags it by its grip alone
    Given I open the address "/demo/runs/123459"
    And the server has had time to answer
    And I press the toggle button of the menu
    And I hold the page on a phone
    When I edit the page
    Then the widgets are shown by their names alone
    When I tap the cell "timeline-run"
    And I tap "Up" in the panel
    And I tap "Up" in the panel
    And I tap "Put it here" in the panel
    Then the cell "timeline-run" fills the slots "2-1/2-3"
    And the cell "steps-run" fills the slots "3-3/3-3"
    When I drag the cell "timeline-run" by its grip onto the cell "descriptions-run"
    Then the cell "timeline-run" fills the slots "3-1/3-2"
    # A finger is wider than an edge: there is none under it, and nothing is pulled by accident.
    When I tap "Whole page" above the grid
    And I scroll the page with a finger from the edge between the cells "dialog-retry" and "echo-route"
    Then the edit banner counts 2 changes
